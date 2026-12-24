import { beforeEach, afterEach, expect, test } from 'vitest';
import { makeRepos, type RepoFixture } from './testkit';
let f: RepoFixture;
beforeEach(async () => {
  f = await makeRepos({ now: () => 1_800_000_000_000 });
});
afterEach(() => f.close());
test('top_counts_only_live_notes', async () => {
  const n = await f.repos.notes.create({ bodyMd: '#plan', source: 'editor', enqueueClassify: false });
  expect((await f.repos.topics.top(5))[0]).toMatchObject({ name: 'plan', noteCount: 1 });
  await f.repos.notes.trash(n.id);
  expect(await f.repos.topics.top(5)).toHaveLength(0);
});
test('topics_reuse_turkish_equivalent_names', async () => {
  await f.repos.notes.create({ bodyMd: '#ışık', source: 'editor', enqueueClassify: false });
  await f.repos.notes.create({ bodyMd: '#isik', source: 'editor', enqueueClassify: false });
  expect(await f.repos.topics.top(10)).toMatchObject([{ name: 'ışık', noteCount: 2 }]);
});
