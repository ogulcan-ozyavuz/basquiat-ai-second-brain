import { beforeEach, afterEach, expect, test } from 'vitest';
import { makeRepos, type RepoFixture } from './testkit';
let f: RepoFixture;
beforeEach(async () => {
  f = await makeRepos({ now: () => 1_800_000_000_000 });
});
afterEach(() => f.close());
test('version_restore_snapshots_first', async () => {
  const n = await f.repos.notes.create({
    title: 'Original',
    bodyMd: 'Original body',
    source: 'editor',
    enqueueClassify: false,
  });
  const v = await f.repos.versions.snapshot(n.id, 'before_ai_edit');
  await f.repos.notes.update(n.id, { title: 'New', bodyMd: 'New body' });
  f.emitted.length = 0;
  expect((await f.repos.versions.restore(v.id)).title).toBe('Original');
  expect((await f.repos.versions.list(n.id)).some((v) => v.reason === 'before_restore' && v.title === 'New')).toBe(
    true,
  );
  expect(f.emitted).toHaveLength(1);
});

test('restore_cas_conflict_writes_nothing', async () => {
  const n = await f.repos.notes.create({
    title: 'Original',
    bodyMd: 'Original body',
    source: 'editor',
    enqueueClassify: false,
  });
  const version = await f.repos.versions.snapshot(n.id, 'before_ai_edit');
  const changed = await f.repos.notes.update(n.id, { bodyMd: 'Working body' });
  const batch = f.db.batch.bind(f.db);
  let raced = false;
  let expected: unknown;
  f.db.batch = async (statements) => {
    if (!raced) {
      raced = true;
      await f.repos.notes.update(n.id, { bodyMd: 'Winning body' });
      expected = await f.repos.versions.list(n.id);
      f.emitted.length = 0;
    }
    await batch(statements);
  };
  await expect(
    f.repos.versions.restore(version.id, { expectedContentHash: changed.contentHash }),
  ).rejects.toMatchObject({ name: 'NoteConflictError', noteId: n.id });
  expect((await f.repos.notes.get(n.id))?.bodyMd).toBe('Winning body');
  expect(await f.repos.versions.list(n.id)).toEqual(expected);
  expect(f.emitted).toHaveLength(0);
});
