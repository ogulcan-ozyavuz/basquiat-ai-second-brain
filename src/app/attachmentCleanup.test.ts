import { afterEach, expect, test } from 'vitest';
import { makeRepos, type RepoFixture } from '../data/repos/testkit';
import { ORPHAN_AGE_MS, removeOrphanAttachments } from './attachmentCleanup';

const NOW = 1_800_000_000_000;
const name = (n: number) => `01JFZ8K3M4N5P6Q7R8S9T0V1W${n}.png`;
let f: RepoFixture;
afterEach(() => f.close());

test('deletes only old images that no note, trashed note or version mentions', async () => {
  f = await makeRepos({ now: () => NOW });
  const note = (bodyMd: string) => f.repos.notes.create({ bodyMd, source: 'editor', enqueueClassify: false });
  await note(`![](attachments/${name(1)})`);
  const trashed = await note(`![](attachments/${name(2)})`);
  await f.repos.notes.trash(trashed.id);
  // An hour later the user removes the image; the hourly snapshot keeps the old body for version restore.
  const edited = await note(`![](attachments/${name(3)})`);
  await f.db.execute('UPDATE note_versions SET created_at = 0');
  await f.repos.notes.update(edited.id, { bodyMd: 'image removed' });
  await note(`[a plain link](attachments/${name(4)})`);
  const old = NOW - ORPHAN_AGE_MS;
  const stored = [1, 2, 3, 4, 5].map((n) => ({ name: name(n), modifiedAt: old }));
  stored.push({ name: name(6), modifiedAt: NOW - 60_000 }); // pasted a minute ago, note not saved yet
  const removed: string[][] = [];
  const result = await removeOrphanAttachments(
    f.db,
    { list: async () => stored, remove: async (names) => void removed.push(names) },
    NOW,
  );
  expect(result).toEqual([name(5)]);
  expect(removed).toEqual([[name(5)]]);
});
