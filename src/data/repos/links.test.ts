import { afterEach, beforeEach, expect, test } from 'vitest';
import { makeRepos, type RepoFixture } from './testkit';
let f: RepoFixture;
beforeEach(async () => {
  f = await makeRepos();
});
afterEach(() => f.close());
const note = (title: string, bodyMd = 'Shared #plan #work') =>
  f.repos.notes.create({ title, bodyMd, source: 'editor', enqueueClassify: false });
test('links_for_note_groups_and_replace_ai_keeps_rejected', async () => {
  const a = await note('A');
  const b = await note('B', '[[A]]');
  await f.repos.links.replaceAi(a.id, [{ noteId: b.id, strength: 0.8, reason: 'Shared' }]);
  const groups = await f.repos.links.forNote(a.id);
  expect(groups.backlinks[0]?.noteId).toBe(b.id);
  expect(groups.aiRelated[0]?.noteId).toBe(b.id);
  await f.repos.links.reject(groups.aiRelated[0]!.linkId!);
  await f.repos.links.replaceAi(a.id, [{ noteId: b.id, strength: 0.9, reason: 'Again' }]);
  expect((await f.repos.links.forNote(a.id)).aiRelated).toHaveLength(0);
});
test('ai_candidates_exclude_private_deleted_rejected', async () => {
  const a = await note('Shared');
  const b = await note('Shared');
  const c = await note('Shared');
  const d = await note('Shared');
  await f.repos.notes.setPrivate(b.id, true);
  await f.repos.notes.trash(c.id);
  expect((await f.repos.links.candidatesForAi(a.id)).map((n) => n.id)).toEqual([d.id]);
  await f.repos.links.replaceAi(a.id, [{ noteId: d.id, strength: 0.8, reason: 'Shared' }]);
  await f.repos.links.reject((await f.repos.links.forNote(a.id)).aiRelated[0]!.linkId!);
  expect(await f.repos.links.candidatesForAi(a.id)).toHaveLength(0);
});
test('undirected_ai_links_display_once_and_reject_as_pair', async () => {
  const a = await note('A');
  const b = await note('B');
  await f.repos.links.replaceAi(a.id, [{ noteId: b.id, strength: 0.8, reason: 'Shared' }]);
  await f.repos.links.replaceAi(b.id, [{ noteId: a.id, strength: 0.9, reason: 'Shared' }]);
  const related = (await f.repos.links.forNote(a.id)).aiRelated;
  expect(related).toHaveLength(1);
  await f.repos.links.reject(related[0]!.linkId!);
  expect((await f.repos.links.forNote(a.id)).aiRelated).toHaveLength(0);
});
test('candidates_include_fts_topic_matches_without_matching_title', async () => {
  const a = await note('Quarterly review', '#pricing strategy');
  const b = await note('Different heading', 'Pricing options for the launch');
  expect((await f.repos.links.candidatesForAi(a.id)).map((n) => n.id)).toContain(b.id);
});

test('wikilink_targets_one_per_title_with_category', async () => {
  const category = await f.repos.categories.create({ name: 'Work', createdBy: 'user' });
  const target = await note('Işık');
  const deleted = await note('Deleted');
  await f.repos.notes.setFiling(target.id, { categoryId: category.id }, 'user');
  const source = await note('Source', '[[Işık]] [[Işık]] [[Missing]] [[Deleted]]');
  await f.repos.notes.trash(deleted.id);
  await f.repos.links.addManual(source.id, target.id, 'Not a wikilink');
  f.emitted.length = 0;
  expect(await f.repos.links.wikilinkTargets(source.id)).toEqual([
    { title: 'Işık', noteId: target.id, categoryId: category.id },
    { title: 'Missing', noteId: null, categoryId: null },
    { title: 'Deleted', noteId: null, categoryId: null },
  ]);
  expect(await f.repos.links.wikilinkTargets('missing')).toEqual([]);
  expect(f.emitted).toHaveLength(0);
  await f.repos.notes.trash(source.id);
  expect(await f.repos.links.wikilinkTargets(source.id)).toEqual([]);
});

test('replace_ai_does_not_recreate_links_after_source_privacy_cleanup', async () => {
  const source = await note('Source');
  const target = await note('Target');
  const batch = f.db.batch.bind(f.db);
  let raced = false;
  f.db.batch = async (statements) => {
    if (!raced) {
      raced = true;
      await f.repos.notes.setPrivate(source.id, true);
    }
    await batch(statements);
  };
  await f.repos.links.replaceAi(source.id, [{ noteId: target.id, strength: 0.9, reason: 'Related' }]);
  expect(await f.db.select("SELECT * FROM note_links WHERE kind='ai'")).toEqual([]);
});
