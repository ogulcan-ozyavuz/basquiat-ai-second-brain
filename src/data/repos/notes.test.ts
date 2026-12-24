import { afterEach, beforeEach, expect, test } from 'vitest';
import { makeRepos, type RepoFixture } from './testkit';
let f: RepoFixture;
let now = 1_800_000_000_000;
beforeEach(async () => {
  f = await makeRepos({ now: () => now });
});
afterEach(() => f.close());
const create = (title = '', bodyMd = 'A sufficiently long note') =>
  f.repos.notes.create({ title, bodyMd, source: 'capture', enqueueClassify: true });

test('create_writes_fts_mentions_hashtags_wikilinks', async () => {
  const person = await f.repos.people.create({ name: 'Ayşe', handle: 'ayse', isTeamMember: true, createdBy: 'user' });
  const target = await create('Target');
  const n = await create('Işık', '@ayse #plan [[Target]]');
  expect((await f.repos.notes.get(n.id))?.people[0]?.id).toBe(person.id);
  expect((await f.repos.notes.get(n.id))?.topics[0]?.name).toBe('plan');
  expect(await f.db.select('SELECT dst_id FROM note_links WHERE src_id = ?', [n.id])).toEqual([{ dst_id: target.id }]);
  expect((await f.repos.search.notes('isik'))[0]?.noteId).toBe(n.id);
});
test('create_private_sets_skipped_and_no_job', async () => {
  const n = await f.repos.notes.create({
    bodyMd: 'private',
    source: 'capture',
    enqueueClassify: true,
    aiExcluded: true,
  });
  expect(n.aiStatus).toBe('skipped');
  expect(await f.db.select('SELECT * FROM ai_jobs')).toHaveLength(0);
});
test('create_capture_enqueues_classify_once', async () => {
  const n = await create();
  expect(n.aiStatus).toBe('queued');
  expect(await f.db.select('SELECT * FROM ai_jobs WHERE target_id = ?', [n.id])).toHaveLength(1);
  expect(f.emitted).toHaveLength(1);
});
test('update_recomputes_hash_and_snapshots_hourly', async () => {
  const n = await create();
  const first = await f.repos.notes.update(n.id, { bodyMd: 'changed' });
  expect(first.contentHash).not.toBe(n.contentHash);
  await f.repos.notes.update(n.id, { bodyMd: 'changed again' });
  expect(await f.repos.versions.list(n.id)).toHaveLength(1);
  now += 3_600_001;
  await f.repos.notes.update(n.id, { bodyMd: 'hour later' });
  expect(await f.repos.versions.list(n.id)).toHaveLength(2);
});
test('title_change_rewrites_wikilinks_only_for_linked_notes', async () => {
  const a = await create('Same');
  const b = await create('Same');
  const x = await create('X', '[[Same]] [[Same]]');
  const y = await create('Y', '[[Same]]');
  await f.repos.notes.update(x.id, {
    wikilinkTargets: [
      { title: 'Same', noteId: a.id },
      { title: 'Same', noteId: b.id },
    ],
  });
  await f.repos.notes.update(y.id, { wikilinkTargets: [{ title: 'Same', noteId: b.id }] });
  await f.repos.notes.update(a.id, { title: 'Renamed' });
  expect((await f.repos.notes.get(x.id))?.bodyMd).toBe('[[Renamed]] [[Renamed]]');
  expect((await f.repos.notes.get(y.id))?.bodyMd).toBe('[[Same]]');
});
test('clearing a title, or a title with ], never corrupts the notes that link to it', async () => {
  const target = await create('Pricing');
  const linker = await create('Linker', 'See [[Pricing]] for details');
  await f.repos.notes.update(target.id, { title: '' });
  await f.repos.notes.update(target.id, { title: 'Plan [v2]' });
  expect((await f.repos.notes.get(linker.id))?.bodyMd).toBe('See [[Pricing]] for details');
  await f.repos.notes.update(target.id, { title: 'Pricing v2' });
  expect((await f.repos.notes.get(linker.id))?.bodyMd).toBe('See [[Pricing v2]] for details');
  expect(await f.db.select('SELECT dst_id FROM note_links WHERE src_id=?', [linker.id])).toEqual([
    { dst_id: target.id },
  ]);
});
test('dangling_wikilink_resolves_when_title_appears', async () => {
  const x = await create('X', '[[Later]] [[Later]]');
  const target = await create('Later');
  expect(await f.db.select('SELECT dst_id FROM note_links WHERE src_id = ?', [x.id])).toEqual([{ dst_id: target.id }]);
});
test('set_filing_by_ai_never_overwrites_user_lock', async () => {
  const n = await create();
  const c = await f.repos.categories.create({ name: 'Work', createdBy: 'user' });
  await f.repos.notes.setFiling(n.id, { categoryId: c.id }, 'user');
  expect((await f.repos.notes.setFiling(n.id, { categoryId: null }, 'ai')).categoryId).toBe(c.id);
});
test('set_private_clears_ai_outputs_and_cancels_jobs', async () => {
  const n = await create();
  await f.db.execute("UPDATE notes SET ai_summary = 'secret', ai_hash = 'hash' WHERE id = ?", [n.id]);
  await f.repos.notes.setPrivate(n.id, true);
  expect(await f.repos.notes.get(n.id)).toMatchObject({ aiStatus: 'skipped', aiSummary: null, aiHash: null });
  expect(
    await f.db.select("SELECT * FROM ai_jobs WHERE target_id = ? AND status IN ('queued','running')", [n.id]),
  ).toHaveLength(0);
});
test('list_pins_first_and_paginates', async () => {
  const a = await create('A');
  now++;
  const b = await create('B');
  await f.repos.notes.setPinned(a.id, true);
  expect((await f.repos.notes.list({}, { limit: 1, offset: 0 }))[0]?.id).toBe(a.id);
  expect((await f.repos.notes.list({}, { limit: 1, offset: 1 }))[0]?.id).toBe(b.id);
});
test('trash_hides_from_list_and_search_and_purge_trashed_before', async () => {
  const n = await create('Findable');
  await f.repos.notes.trash(n.id);
  expect(await f.repos.notes.count({})).toBe(0);
  expect(await f.repos.search.notes('Findable')).toHaveLength(0);
  expect(await f.repos.notes.listTrash()).toHaveLength(1);
  expect(await f.repos.notes.purgeTrashedBefore(now + 1)).toBe(1);
  expect(await f.repos.notes.listTrash()).toHaveLength(0);
});
test('delete forever does nothing to a note that was restored meanwhile', async () => {
  const n = await create('Restored by undo');
  await f.repos.notes.trash(n.id);
  await f.repos.notes.restore(n.id);
  await f.repos.notes.purge(n.id);
  expect(await f.repos.notes.get(n.id)).toMatchObject({ title: 'Restored by undo', deletedAt: null });
  expect((await f.repos.search.notes('Restored'))[0]?.noteId).toBe(n.id);
});
test('handles_50k_character_body_and_filing_accuracy_counts', async () => {
  const n = await create('', 'a'.repeat(50_000));
  expect((await f.repos.notes.get(n.id))?.bodyMd).toHaveLength(50_000);
  expect(await f.repos.notes.filingAccuracy()).toEqual({ total: 0, kept: 0 });
});

test('restore_filing_restores_sources', async () => {
  const n = await create();
  const c = await f.repos.categories.create({ name: 'Work', createdBy: 'user' });
  await f.repos.notes.setFiling(n.id, { categoryId: c.id }, 'ai');
  f.emitted.length = 0;
  expect(
    await f.repos.notes.restoreFiling(
      n.id,
      { categoryId: null, categorySource: null, projectId: null, projectSource: 'user' },
      { categoryId: c.id, projectId: null },
    ),
  ).toBe(true);
  expect(await f.repos.notes.get(n.id)).toMatchObject({
    categoryId: null,
    categorySource: null,
    projectId: null,
    projectSource: 'user',
  });
  expect(f.emitted).toHaveLength(1);
});
test('restore_filing_conflict_returns_false', async () => {
  const n = await create();
  f.emitted.length = 0;
  expect(
    await f.repos.notes.restoreFiling(
      n.id,
      { categoryId: null, categorySource: 'user', projectId: null, projectSource: null },
      { categoryId: 'different', projectId: null },
    ),
  ).toBe(false);
  expect(f.emitted).toHaveLength(0);
  expect((await f.repos.notes.get(n.id))?.categorySource).toBeNull();
});
test('explicit_null_pins_use_normal_resolution_and_ai_title_renames_backlinks', async () => {
  const a = await create('Same');
  now++;
  const b = await create('Same');
  const linked = await create('Linked', '[[Same]]');
  await f.repos.notes.update(linked.id, { wikilinkTargets: [{ title: 'Same', noteId: a.id }] });
  await f.repos.notes.update(linked.id, { wikilinkTargets: [{ title: 'Same', noteId: null }] });
  expect(await f.db.select('SELECT dst_id FROM note_links WHERE src_id=?', [linked.id])).toEqual([{ dst_id: b.id }]);
  await f.db.execute("UPDATE notes SET title_source='ai' WHERE id=?", [b.id]);
  await f.repos.notes.setAiTitle(b.id, 'New title');
  expect((await f.repos.notes.get(linked.id))?.bodyMd).toBe('[[New title]]');
  expect((await f.repos.notes.get(b.id))?.titleSource).toBe('ai');
});
test('emits_one_change_per_write_for_note_and_filing_mutations', async () => {
  const n = await create();
  const other = await create('Other');
  const category = await f.repos.categories.create({ name: 'Work', createdBy: 'user' });
  const project = await f.repos.projects.create({ name: 'Nuvio', createdBy: 'user' });
  const person = await f.repos.people.create({ name: 'Person', createdBy: 'user', isTeamMember: false });
  const writes = [
    () => f.repos.notes.update(n.id, { bodyMd: 'Edited body' }),
    () => f.repos.notes.setFiling(n.id, { categoryId: category.id, projectId: project.id }, 'user'),
    () => f.repos.notes.setPinned(n.id, true),
    () => f.repos.notes.setAiState(n.id, { status: 'failed', error: 'test' }),
    () => f.repos.notes.setPrivate(n.id, true),
    () => f.repos.notes.setPrivate(n.id, false),
    () => f.repos.categories.update(category.id, { description: 'Updated' }),
    () => f.repos.categories.reorder(category.id, null, null),
    () => f.repos.projects.update(project.id, { description: 'Updated' }),
    () => f.repos.projects.setBrief(project.id, 'Brief', 1, []),
    () => f.repos.people.update(person.id, { role: 'Updated' }),
    () => f.repos.people.archive(person.id),
    () => f.repos.versions.snapshot(n.id, 'before_ai_edit'),
    () => f.repos.links.addManual(n.id, other.id, null),
    () => f.repos.notes.trash(n.id),
    () => f.repos.notes.restore(n.id),
    () => f.repos.notes.purge(n.id),
  ];
  for (const write of writes) {
    f.emitted.length = 0;
    await write();
    expect(f.emitted).toHaveLength(1);
  }
});

test('ai_title_does_not_overwrite_concurrent_user_save', async () => {
  const n = await create('', 'Original body');
  const source = await create('Source', '[[AI suggestion]]');
  const batch = f.db.batch.bind(f.db);
  let raced = false;
  f.db.batch = async (statements) => {
    if (!raced) {
      raced = true;
      await f.repos.notes.update(n.id, { title: 'User title', bodyMd: 'Current body' });
    }
    await batch(statements);
  };
  await f.repos.notes.setAiTitle(n.id, 'AI suggestion');
  expect(await f.repos.notes.get(n.id)).toMatchObject({
    title: 'User title',
    bodyMd: 'Current body',
    titleSource: 'user',
  });
  expect(await f.repos.links.wikilinkTargets(source.id)).toEqual([
    { title: 'AI suggestion', noteId: null, categoryId: null },
  ]);
  expect((await f.repos.search.notes('User title'))[0]?.noteId).toBe(n.id);
});

test('ai_title_checks_privacy_and_deletion_at_commit', async () => {
  for (const mode of ['private', 'trash'] as const) {
    const n = await create('', 'Original body');
    const batch = f.db.batch.bind(f.db);
    let raced = false;
    f.db.batch = async (statements) => {
      if (!raced) {
        raced = true;
        if (mode === 'private') await f.repos.notes.setPrivate(n.id, true);
        else await f.repos.notes.trash(n.id);
      }
      await batch(statements);
    };
    await f.repos.notes.setAiTitle(n.id, 'Must not apply');
    expect((await f.db.select<{ title: string }>('SELECT title FROM notes WHERE id=?', [n.id]))[0]?.title).toBe('');
    f.db.batch = batch;
  }
});

test('rename_rewrites_equivalent_prose_links_but_preserves_code', async () => {
  const target = await create('Target');
  const body = '[[Target]] [[target]] `[[Target]]`\n```md\n[[Target]]\n```\n[[TARGET]]';
  const source = await create('Source', body);
  const batch = f.db.batch.bind(f.db);
  let raced = false;
  f.db.batch = async (statements) => {
    if (!raced) {
      raced = true;
      await f.db.execute('UPDATE notes SET pinned=1 WHERE id=?', [source.id]);
    }
    await batch(statements);
  };
  await f.repos.notes.update(target.id, { title: 'Renamed' });
  expect((await f.repos.notes.get(source.id))?.bodyMd).toBe(
    '[[Renamed]] [[Renamed]] `[[Target]]`\n```md\n[[Target]]\n```\n[[Renamed]]',
  );
});

test('update_cas_conflict_writes_nothing', async () => {
  const n = await create('Before', 'Original #oldtag');
  const batch = f.db.batch.bind(f.db);
  let raced = false;
  let expectedRows: unknown;
  f.db.batch = async (statements) => {
    if (!raced) {
      raced = true;
      await f.repos.notes.update(n.id, { bodyMd: 'Winning #newtag' });
      expectedRows = await f.db.select('SELECT * FROM note_versions WHERE note_id=?', [n.id]);
      f.emitted.length = 0;
    }
    await batch(statements);
  };
  await expect(
    f.repos.notes.update(n.id, { title: 'Losing', bodyMd: 'Wrong #loser' }, { expectedContentHash: n.contentHash }),
  ).rejects.toMatchObject({ name: 'NoteConflictError', noteId: n.id });
  expect(await f.repos.notes.get(n.id)).toMatchObject({
    title: 'Before',
    bodyMd: 'Winning #newtag',
    topics: [{ name: 'newtag' }],
  });
  expect(await f.db.select('SELECT * FROM note_versions WHERE note_id=?', [n.id])).toEqual(expectedRows);
  expect(await f.repos.search.notes('Losing')).toEqual([]);
  expect(f.emitted).toHaveLength(0);
});

test('update_cas_success', async () => {
  const n = await create('Before');
  f.emitted.length = 0;
  const updated = await f.repos.notes.update(n.id, { bodyMd: 'Accepted #tag' }, { expectedContentHash: n.contentHash });
  expect(updated.bodyMd).toBe('Accepted #tag');
  expect(updated.contentHash).not.toBe(n.contentHash);
  expect(f.emitted).toHaveLength(1);
});

test('private_note_enqueues_project_brief_in_same_batch', async () => {
  const p = await f.repos.projects.create({ name: 'Nuvio', createdBy: 'user' });
  const n = await create();
  await f.repos.notes.setFiling(n.id, { projectId: p.id }, 'user');
  await f.repos.projects.setBrief(p.id, 'An old brief', 1, [n.id]);
  f.emitted.length = 0;
  await f.repos.notes.setPrivate(n.id, true);
  expect((await f.repos.projects.get(p.id))?.briefNoteCount).toBe(0);
  expect(await f.db.select("SELECT target_id FROM ai_jobs WHERE kind='project_brief' AND status='queued'")).toEqual([
    { target_id: p.id },
  ]);
  expect(f.emitted).toHaveLength(1);
});

test('moving a note out of a project makes that project brief unservable before it turns private', async () => {
  const a = await f.repos.projects.create({ name: 'Atlas', createdBy: 'user' });
  const b = await f.repos.projects.create({ name: 'Nuvio', createdBy: 'user' });
  const n = await create();
  await f.repos.notes.setFiling(n.id, { projectId: a.id }, 'user');
  await f.repos.projects.setBrief(a.id, 'Brief built from n', 1, [n.id]);
  await f.repos.notes.setFiling(n.id, { projectId: b.id }, 'user');
  await f.repos.notes.setPrivate(n.id, true);
  expect((await f.repos.projects.get(a.id))?.briefNoteCount).toBe(0);
});

test('a brief whose source note went private meanwhile is not saved as servable', async () => {
  const p = await f.repos.projects.create({ name: 'Nuvio', createdBy: 'user' });
  const n = await create();
  await f.repos.notes.setFiling(n.id, { projectId: p.id }, 'user');
  await f.repos.notes.setPrivate(n.id, true);
  await f.repos.projects.setBrief(p.id, 'Brief written before the note went private', 1, [n.id]);
  expect((await f.repos.projects.get(p.id))?.briefNoteCount).toBe(0);
});
