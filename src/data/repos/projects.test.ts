import { beforeEach, afterEach, expect, test } from 'vitest';
import { makeRepos, type RepoFixture } from './testkit';
let f: RepoFixture;
beforeEach(async () => {
  f = await makeRepos({ now: () => 1_800_000_000_000 });
});
afterEach(() => f.close());
test('merge_projects_moves_notes_and_adds_aliases', async () => {
  const a = await f.repos.projects.create({ name: 'Işık', aliases: ['Old'], createdBy: 'user' });
  const b = await f.repos.projects.create({ name: 'Target', createdBy: 'user' });
  const n = await f.repos.notes.create({
    bodyMd: 'Work meeting',
    source: 'editor',
    projectId: a.id,
    enqueueClassify: false,
  });
  f.emitted.length = 0;
  await f.repos.projects.merge(a.id, b.id);
  expect((await f.repos.notes.get(n.id))?.projectId).toBe(b.id);
  expect((await f.repos.projects.findByNameOrAlias('isik'))?.id).toBe(b.id);
  expect((await f.repos.projects.get(b.id))?.aliases).toEqual(['Işık', 'Old']);
  expect(f.emitted).toHaveLength(1);
});

test('overview_returns_newest_limit_in_chronological_order', async () => {
  const project = await f.repos.projects.create({ name: 'Nuvio', createdBy: 'user' });
  await f.db.batch(
    Array.from({ length: 205 }, (_, i) => ({
      sql: "INSERT INTO notes (id,title,body_md,source,project_id,content_hash,created_at,updated_at) VALUES (?,?,?,'editor',?,'hash',?,?)",
      params: [`note-${i}`, `Note ${i}`, i === 204 ? 'Latest pricing decision' : 'Older discussion', project.id, i, i],
    })),
  );
  await f.db.execute("UPDATE notes SET ai_excluded=1 WHERE id='note-203'");
  const overview = await f.repos.projects.overviewForAi(project.id, { limit: 200 });
  expect(overview.timeline).toHaveLength(200);
  expect(overview.timeline[0]?.date).toBe(4);
  expect(overview.timeline.at(-1)).toMatchObject({ noteId: 'note-204', summary: 'Latest pricing decision' });
});
