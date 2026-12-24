import { afterEach, beforeEach, expect, test } from 'vitest';
import { makeRepos, type RepoFixture } from './testkit';
import { createSearchRepo } from './search';
let f: RepoFixture;
beforeEach(async () => {
  f = await makeRepos();
});
afterEach(() => f.close());
const note = (title: string, bodyMd = 'some words') =>
  f.repos.notes.create({ title, bodyMd, source: 'editor', enqueueClassify: false });
test('turkish_folding_matches_both_ways', async () => {
  const a = await note('ışık İstanbul');
  expect((await f.repos.search.notes('isik Istanbul'))[0]?.noteId).toBe(a.id);
  const b = await note('isik Istanbul');
  expect(await f.repos.search.notes('ışık İstanbul')).toHaveLength(2);
  expect(b.id).not.toBe(a.id);
});
test('prefix_and_phrase_queries_and_title_ranks_above_body', async () => {
  const a = await note('pricing plan');
  await note('Other', 'pricing plan');
  await note('pricing different plan');
  expect((await f.repos.search.notes('pric pla'))[0]?.noteId).toBe(a.id);
  expect(await f.repos.search.notes('"pricing plan"')).toHaveLength(2);
});
test('for_ai_excludes_private_and_filters_note_ids', async () => {
  const a = await note('Find');
  const b = await note('Find');
  await f.repos.notes.setPrivate(a.id, true);
  expect((await f.repos.search.notes('Find', { forAi: true })).map((n) => n.noteId)).toEqual([b.id]);
  expect(await f.repos.search.notes('Find', { filter: { noteIds: [] } })).toHaveLength(0);
});
test('snippet_highlights_original_text_and_like_fallback', async () => {
  const n = await note('Other', 'Bugün ışık İstanbul üzerinde');
  const search = createSearchRepo({ db: f.db, now: Date.now, emit: () => {} }, { fts5: false });
  const [hit] = await search.notes('isik');
  expect(hit?.noteId).toBe(n.id);
  expect(hit?.snippet.slice(...hit.highlights[0]!)).toBe('ışık');
  expect((await f.repos.search.notes('isik'))[0]?.highlights).toEqual(hit?.highlights);
});
test('filter_by_project_person_and_note_ids', async () => {
  const project = await f.repos.projects.create({ name: 'Nuvio', createdBy: 'user' });
  const person = await f.repos.people.create({ name: 'Ayşe', handle: 'ayse', createdBy: 'user', isTeamMember: true });
  const a = await note('Find', '@ayse discussion');
  const b = await note('Find');
  await f.repos.notes.setFiling(a.id, { projectId: project.id }, 'user');
  expect(
    (
      await f.repos.search.notes('Find', {
        filter: { projectId: project.id, personId: person.id, noteIds: [a.id, b.id] },
      })
    ).map((n) => n.noteId),
  ).toEqual([a.id]);
  expect(await f.repos.search.notes('Find', { filter: { projectId: project.id, noteIds: [b.id] } })).toHaveLength(0);
});
test('ordinary_table_fallback_supports_index_writes_and_search', async () => {
  await f.db.execute(
    'DROP TABLE notes_fts; CREATE TABLE notes_fts (note_id TEXT PRIMARY KEY,title TEXT,body TEXT,topics TEXT,people TEXT);',
  );
  const n = await note('İstanbul ışık');
  expect((await f.repos.search.notes('Istanbul isik'))[0]?.noteId).toBe(n.id);
  await f.repos.notes.update(n.id, { title: 'Changed ışık' });
  expect((await f.repos.search.notes('changed'))[0]?.noteId).toBe(n.id);
});
test('images are indexed by their alt text, never their file names', async () => {
  const n = await note('Board', 'Before ![Whiteboard sketch](attachments/01JFZ8K3M4N5P6Q7R8S9T0V1W2.png) after');
  expect((await f.repos.search.notes('whiteboard'))[0]?.noteId).toBe(n.id);
  expect(await f.repos.search.notes('png')).toEqual([]);
  expect(await f.repos.search.notes('attachments')).toEqual([]);
});
