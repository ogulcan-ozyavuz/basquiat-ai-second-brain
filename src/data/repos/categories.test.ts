import { beforeEach, afterEach, expect, test } from 'vitest';
import { makeRepos, type RepoFixture } from './testkit';
let f: RepoFixture;
beforeEach(async () => {
  f = await makeRepos({ now: () => 1_800_000_000_000 });
});
afterEach(() => f.close());
test('archive_category_requeues_notes_and_emits_once', async () => {
  await f.repos.categories.seedDefaults();
  expect(await f.repos.categories.list()).toHaveLength(5);
  const c = (await f.repos.categories.list())[0]!;
  const n = await f.repos.notes.create({
    bodyMd: 'Work meeting',
    source: 'editor',
    categoryId: c.id,
    enqueueClassify: false,
  });
  f.emitted.length = 0;
  await f.repos.categories.archive(c.id);
  expect((await f.repos.notes.get(n.id))?.categoryId).toBeNull();
  expect(await f.db.select('SELECT * FROM ai_jobs WHERE target_id = ?', [n.id])).toHaveLength(1);
  expect(f.emitted).toHaveLength(1);
});
