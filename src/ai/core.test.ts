import { describe, it, expect, vi } from 'vitest';
import type { Repos } from '../data/repos/types';
import { FakeClient, toolReply, reply } from './testing/fakeClient';
import { runClassify, runLink, runProjectBrief, shouldReclassify, resolveModels, parseCitations } from './index';
import { setup, note, classified } from './testing/fixtures';
describe('classify', () => {
  it('builds_cached_system_and_context_blocks and maps validated fields', async () => {
    const { deps, client, classification } = setup([toolReply('file_note', classified)]);
    await runClassify('n', deps);
    expect(client.requests[0].params.system).toEqual(
      expect.arrayContaining([expect.objectContaining({ cache_control: { type: 'ephemeral' } })]),
    );
    expect(client.requests[0].params.system as unknown[]).toHaveLength(2);
    expect(classification.apply).toHaveBeenCalledWith(
      'n',
      expect.objectContaining({ classifiedHash: 'hash', keyPoints: [], category: { existingId: 'c', confidence: 1 } }),
    );
  });
  it('truncates_body_at_12000_with_marker', async () => {
    const { deps, client, notes } = setup([toolReply('file_note', classified)]);
    vi.mocked(notes.get).mockResolvedValue({ ...note, bodyMd: 'x'.repeat(50000) });
    await runClassify('n', deps);
    expect(JSON.stringify(client.requests[0].params.messages)).toContain('[truncated]');
    expect(JSON.stringify(client.requests[0].params.messages).length).toBeLessThan(12500);
  });
  it('repairs_once_then_fails and sets failed status', async () => {
    const { deps, client, notes } = setup([toolReply('file_note', {}), toolReply('file_note', {})]);
    await expect(runClassify('n', deps)).rejects.toThrow();
    expect(client.requests).toHaveLength(2);
    expect(notes.setAiState).toHaveBeenLastCalledWith(
      'n',
      expect.objectContaining({ status: 'failed', error: expect.any(String) }),
    );
  });
  it('skips_private_notes', async () => {
    const { deps, client, notes } = setup();
    vi.mocked(notes.get).mockResolvedValue({ ...note, aiExcluded: true });
    await runClassify('n', deps);
    expect(client.requests).toHaveLength(0);
  });
});
it('link drops unknown ids and strengths below 0.5', async () => {
  const { deps } = setup([
    toolReply('relate_notes', {
      related: [
        { note_id: 'a', strength: 0.5, reason: 'Related' },
        { note_id: 'b', strength: 0.49, reason: 'Weak' },
        { note_id: 'evil', strength: 1, reason: 'Unknown' },
      ],
    }),
  ]);
  const links: Pick<Repos['links'], 'candidatesForAi' | 'replaceAi'> = {
    candidatesForAi: async () => [
      { id: 'a', title: 'A', summary: 'A', createdAt: 1 },
      { id: 'b', title: 'B', summary: 'B', createdAt: 1 },
    ],
    replaceAi: vi.fn(async () => {}),
  };
  deps.repos.links = links as Repos['links'];
  await runLink('n', deps);
  expect(links.replaceAi).toHaveBeenCalledWith('n', [{ noteId: 'a', strength: 0.5, reason: 'Related' }]);
});
it('brief enforces four exact headings', async () => {
  const { deps } = setup([reply([{ type: 'text', text: '## Wrong', citations: null }])]);
  deps.repos.projects = {
    overviewForAi: async () => ({ project: { name: 'P', description: '', aliases: [] }, timeline: [], noteCount: 0 }),
    setBrief: vi.fn(),
  } as unknown as Repos['projects'];
  await expect(runProjectBrief('p', deps)).rejects.toThrow();
});
it('ratio_and_length_thresholds', () => {
  expect(shouldReclassify(null, 'x')).toBe(true);
  expect(shouldReclassify('same', 'same')).toBe(false);
  expect(shouldReclassify('a\nb\nc\nd\ne', 'a\nb\nc\nd\nf')).toBe(true);
  expect(shouldReclassify('a'.repeat(1000), 'a'.repeat(1120))).toBe(true);
});
it('citations drop unknown ids and number by first appearance', () => {
  expect(
    parseCitations('A [[cite:note:n]] B [[cite:task:t]] C [[cite:note:n]] [[cite:note:x]]', [
      { kind: 'note', id: 'n' },
      { kind: 'task', id: 't' },
    ]),
  ).toEqual({
    text: 'A [1] B [2] C [1] ',
    citations: [
      { kind: 'note', id: 'n' },
      { kind: 'task', id: 't' },
    ],
  });
});
it('models choose newest family and preserve available preferences', async () => {
  const c = new FakeClient();
  c.models = [
    { id: 'haiku-old', displayName: '', createdAt: '2025-01-01' },
    { id: 'haiku-new', displayName: '', createdAt: '2026-01-01' },
    { id: 'sonnet-new', displayName: '', createdAt: '2026-01-01' },
  ];
  expect(await resolveModels(c, { smart: 'sonnet-new' })).toMatchObject({ fast: 'haiku-new', smart: 'sonnet-new' });
});
it('brief writes the four exact headings and filters private project notes before sending', async () => {
  const markdown =
    '## Current state\nActive\n## Key decisions\n- 2026-12-24: Ship\n## Open questions\nNone\n## People\nAda';
  const { deps, client } = setup([reply([{ type: 'text', text: markdown, citations: null }])]);
  const projects: Pick<Repos['projects'], 'overviewForAi' | 'setBrief'> = {
    overviewForAi: async () => ({
      project: {
        id: 'p',
        name: 'P',
        description: 'Project',
        aliases: [],
        color: 'violet',
        status: 'active',
        briefMd: null,
        briefUpdatedAt: null,
        briefNoteCount: 0,
        createdBy: 'user',
        createdAt: 1,
        updatedAt: 1,
      },
      timeline: [
        { noteId: 'n', title: 'N', summary: 'Public', date: 1 },
        { noteId: 'secret', title: 'Secret', summary: 'SECRET', date: 1 },
      ],
      people: [],
      noteCount: 1,
    }),
    setBrief: vi.fn(async () => {}),
  };
  deps.repos.projects = projects as Repos['projects'];
  deps.repos.notes.getMany = async (ids) =>
    ids.map((id) => ({
      ...note,
      id,
      projectId: 'p',
      aiExcluded: id === 'secret',
      aiSummary: id === 'secret' ? 'SECRET' : 'Public',
    }));
  await runProjectBrief('p', deps);
  expect(JSON.stringify(client.requests)).not.toContain('SECRET');
  expect(projects.setBrief).toHaveBeenCalledWith('p', markdown, 1, ['n']);
});
