import { afterEach, expect, test } from 'vitest';
import { makeRepos, type RepoFixture } from './testkit';
let fixture: RepoFixture;
afterEach(() => fixture?.close());
test('settings_json_roundtrip_and_emits_one_change_per_write', async () => {
  fixture = await makeRepos();
  const { repos, emitted } = fixture;
  expect(await repos.settings.get('missing', false)).toBe(false);
  await repos.settings.set('test', { a: ['ışık', 2], enabled: true });
  expect(await repos.settings.get('test', null)).toEqual({ a: ['ışık', 2], enabled: true });
  expect(emitted).toEqual([{ tables: ['settings'], ids: ['test'] }]);
  await repos.settings.delete('test');
  expect(await repos.settings.get('test', null)).toBeNull();
  expect(emitted).toHaveLength(2);
});
