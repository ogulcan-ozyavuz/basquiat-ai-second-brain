import { afterEach, describe, expect, it } from 'vitest';
import type { JSONContent } from '@tiptap/core';
import { markdownToEditorJson } from '../editor/markdown';
import { makeRepos, type RepoFixture } from '../../data/repos/testkit';
import type { Platform, WisprEntry } from '../../platform/types';
import {
  earlierDictations,
  importDictations,
  RAW_GRACE_MS,
  startWisprSync,
  syncOnce,
  textToMarkdown,
  WISPR_KEYS,
} from './sync';

const NOW = 1_800_000_000_000;
const MIN = 60_000;
let fixture: RepoFixture;
afterEach(() => fixture?.close());

function entry(id: string, minutesAgo: number, patch: Partial<WisprEntry> = {}): WisprEntry {
  return {
    id,
    status: 'formatted',
    formattedText: `Dictation ${id}`,
    asrText: `dictation ${id}`,
    app: 'net.whatsapp.WhatsApp',
    appName: 'WhatsApp',
    dictatedAt: NOW - minutesAgo * MIN,
    numWords: 2,
    isArchived: false,
    ...patch,
  };
}
function fakeWispr(history: WisprEntry[]) {
  const reads: number[] = [];
  const wispr: Platform['wispr'] = {
    async status() {
      return { state: 'ok', path: 'flow.sqlite', error: null, appVersion: null, lastDictationAt: null };
    },
    async read({ sinceMs }) {
      reads.push(sinceMs);
      return history.filter((e) => e.dictatedAt >= sinceMs);
    },
  };
  return { platform: { wispr }, reads };
}
async function enable(sinceMinutesAgo: number, excludedApps: string[] = []) {
  await fixture.repos.settings.set(WISPR_KEYS.since, NOW - sinceMinutesAgo * MIN);
  await fixture.repos.settings.set(WISPR_KEYS.excludedApps, excludedApps);
  await fixture.repos.settings.set(WISPR_KEYS.enabled, true);
}
const wisprNotes = () => fixture.repos.notes.list({ sourceDetail: 'wispr' }, { limit: 100, offset: 0 });

describe('Wispr Flow sync', () => {
  it('does nothing until the integration is turned on', async () => {
    fixture = await makeRepos({ now: () => NOW });
    const { platform, reads } = fakeWispr([entry('a', 5)]);
    expect(await syncOnce({ platform, repos: fixture.repos, now: () => NOW })).toBe(0);
    expect(reads).toEqual([]);
  });

  it('imports finished dictations made since it was turned on, at their dictation time, once', async () => {
    fixture = await makeRepos({ now: () => NOW });
    await enable(60);
    const history = [
      entry('before', 90),
      entry('done', 30),
      entry('dismissed', 25, { status: 'dismissed', formattedText: null }),
      entry('blank', 24, { formattedText: '   ' }),
      entry('in-flight', 20, { status: 'processing', formattedText: null }),
      entry('raw-young', 5, { status: 'raw_transcript', formattedText: null }),
      entry('raw-old', 40, { status: 'raw_transcript', formattedText: null, asrText: 'raw words' }),
      entry('archived', 15, { isArchived: true }),
      entry('self', 10, { app: 'com.ogulcan.basquiat' }),
      entry('no-app', 8, { app: null, appName: null }),
    ];
    const { platform } = fakeWispr(history);
    const deps = { platform, repos: fixture.repos, now: () => NOW };
    expect(await syncOnce(deps)).toBe(3);
    const notes = await wisprNotes();
    expect(notes.map((n) => n.snippet).sort()).toEqual(['Dictation done', 'Dictation no-app', 'raw words']);
    const done = notes.find((n) => n.snippet === 'Dictation done')!;
    expect(done.createdAt).toBe(NOW - 30 * MIN);
    expect(done).toMatchObject({ source: 'import', sourceDetail: 'wispr', title: '', aiStatus: 'queued' });
    expect(await fixture.repos.dictations.sourceFor(done.id)).toEqual({
      app: 'net.whatsapp.WhatsApp',
      appName: 'WhatsApp',
    });
    expect(await syncOnce(deps)).toBe(0);
    expect(await wisprNotes()).toHaveLength(3);
  });

  it('picks up a raw transcript once Wispr has given up formatting it, and later rows re-read behind the newest', async () => {
    fixture = await makeRepos({ now: () => NOW });
    await enable(600);
    const history = [entry('first', 300), entry('late', 200, { status: 'raw_transcript', formattedText: null })];
    const { platform, reads } = fakeWispr(history);
    let clock = NOW - 200 * MIN + 1;
    const deps = { platform, repos: fixture.repos, now: () => clock };
    expect(await syncOnce(deps)).toBe(1);
    clock = NOW - 200 * MIN + RAW_GRACE_MS;
    expect(await syncOnce(deps)).toBe(1);
    expect(reads.at(-1)).toBe(NOW - 420 * MIN);
  });

  it('skips excluded apps, including dictations without an app', async () => {
    fixture = await makeRepos({ now: () => NOW });
    await enable(60, ['net.whatsapp.WhatsApp', '']);
    const { platform } = fakeWispr([
      entry('whatsapp', 10),
      entry('unknown', 9, { app: null }),
      entry('notes', 8, { app: 'com.apple.Notes', appName: 'Notes' }),
    ]);
    expect(await syncOnce({ platform, repos: fixture.repos, now: () => NOW })).toBe(1);
    expect((await wisprNotes()).map((n) => n.snippet)).toEqual(['Dictation notes']);
  });

  it('never brings back a dictation whose note was trashed or purged', async () => {
    fixture = await makeRepos({ now: () => NOW });
    await enable(60);
    const { platform } = fakeWispr([entry('gone', 10)]);
    const deps = { platform, repos: fixture.repos, now: () => NOW };
    await syncOnce(deps);
    const [note] = await wisprNotes();
    await fixture.repos.notes.trash(note!.id);
    await fixture.repos.notes.purgeTrashedBefore(NOW + 1);
    expect(await syncOnce(deps)).toBe(0);
    expect(await fixture.repos.dictations.importedIds(['gone'])).toEqual(new Set(['gone']));
  });

  it('rolls back the note when its ledger row cannot be written', async () => {
    fixture = await makeRepos({ now: () => NOW });
    const item = { entry: entry('dup', 5), text: 'Hello' };
    await importDictations(fixture.repos, [item]);
    await expect(importDictations(fixture.repos, [item])).rejects.toThrow();
    expect(await wisprNotes()).toHaveLength(1);
  });

  it('keeps dictated Markdown characters literal', async () => {
    fixture = await makeRepos({ now: () => NOW });
    const samples = [
      '# not a heading',
      '## nor this',
      '- not a list\n+ nor this\n1. nor this\n2) nor this',
      'Title\n---',
      '***',
      'ship it #tag with @mert and [[Nuvio]], email a@b.com, issue #12',
      'a *b* c, `code`, <b>html</b>, back\\slash & more',
    ];
    const text = (node: JSONContent): string =>
      node.type === 'hardBreak'
        ? '\n'
        : (node.text ?? (node.attrs?.char as string | undefined) ?? (node.content ?? []).map(text).join(''));
    for (const sample of samples) {
      const doc = markdownToEditorJson(textToMarkdown(sample));
      expect(doc.content?.map((node) => node.type)).toEqual(['paragraph']);
      expect(text(doc)).toBe(sample);
    }
    await fixture.repos.people.create({ name: 'Mert Can', handle: 'mert', isTeamMember: true, createdBy: 'user' });
    const note = await fixture.repos.dictations.import({
      entryId: 'md',
      bodyMd: textToMarkdown(samples.join('\n\n')),
      app: null,
      appName: null,
      dictatedAt: NOW,
    });
    const detail = await fixture.repos.notes.get(note.id);
    expect(detail!.topics).toEqual([]);
    expect(detail!.people).toEqual([]);
    expect(await fixture.repos.links.wikilinkTargets(note.id)).toEqual([]);
  });

  it('lists finished dictations from before it was turned on for the explicit import', async () => {
    fixture = await makeRepos({ now: () => NOW });
    await enable(60, ['com.apple.Notes']);
    const { platform } = fakeWispr([
      entry('old-1', 600),
      entry('old-2', 300, { status: 'dismissed' }),
      entry('old-notes', 200, { app: 'com.apple.Notes' }),
      entry('old-3', 120),
      entry('new', 10),
    ]);
    const deps = { platform, repos: fixture.repos, now: () => NOW };
    const earlier = await earlierDictations(deps);
    expect(earlier.map((i) => i.entry.id)).toEqual(['old-1', 'old-3']);
    const progress: number[] = [];
    expect(await importDictations(fixture.repos, earlier, (done) => progress.push(done))).toBe(2);
    expect(progress).toEqual([1, 2]);
    expect(await earlierDictations(deps)).toEqual([]);
  });

  it('runs one poll at a time when ticks overlap', async () => {
    fixture = await makeRepos({ now: () => NOW });
    await enable(60);
    const { platform } = fakeWispr([entry('a', 10), entry('b', 9)]);
    const sync = startWisprSync({
      platform: { ...platform, events: { emit: async () => {}, listen: async () => () => {} } },
      repos: fixture.repos,
      now: () => NOW,
      interval: 60_000,
    });
    await Promise.all([sync.tick(), sync.tick(), sync.tick()]);
    sync.stop();
    expect(await wisprNotes()).toHaveLength(2);
  });
});
