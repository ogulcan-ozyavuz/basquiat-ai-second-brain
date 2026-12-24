import { beforeEach, afterEach, expect, test } from 'vitest';
import { makeRepos, type RepoFixture } from './testkit';
let f: RepoFixture;
beforeEach(async () => {
  f = await makeRepos({ now: () => 1_800_000_000_000 });
});
afterEach(() => f.close());
test('people_handle_collision_suffix_and_resolve_prefers_team_member', async () => {
  const a = await f.repos.people.create({ name: 'Ayşe Kaya', createdBy: 'user', isTeamMember: false });
  const b = await f.repos.people.create({ name: 'Ayşe Kaya', createdBy: 'user', isTeamMember: true });
  expect(a.handle).toBe('ayse.kaya');
  expect(b.handle).toBe('ayse.kaya-2');
  expect((await f.repos.people.resolve('ayse'))?.id).toBe(b.id);
  expect(await f.repos.people.search('kaya')).toHaveLength(2);
});
test('archive_person_with_open_tasks_rejects', async () => {
  const p = await f.repos.people.create({ name: 'Ayşe', createdBy: 'user', isTeamMember: true });
  await f.db.execute(
    "INSERT INTO tasks (id,title,position,assignee_id,created_via,created_at,updated_at,last_activity_at) VALUES ('t','Do','a0',?,'board',1,1,1)",
    [p.id],
  );
  await expect(f.repos.people.archive(p.id)).rejects.toThrow('open task');
  expect((await f.repos.people.get(p.id))?.archivedAt).toBeNull();
});

test('person_rename_reindexes_committed_relationships_and_emits_once', async () => {
  const p = await f.repos.people.create({ name: 'Oldname', handle: 'person', createdBy: 'user', isTeamMember: false });
  const first = await f.repos.notes.create({
    title: 'First',
    bodyMd: '@person',
    source: 'editor',
    enqueueClassify: false,
  });
  const second = await f.repos.notes.create({
    title: 'Second',
    bodyMd: 'Notes',
    source: 'editor',
    enqueueClassify: false,
  });
  const batch = f.db.batch.bind(f.db);
  let raced = false;
  f.db.batch = async (statements) => {
    if (!raced) {
      raced = true;
      await f.db.execute("INSERT INTO note_people (note_id,person_id,source) VALUES (?,?,'ai')", [second.id, p.id]);
    }
    await batch(statements);
  };
  f.emitted.length = 0;
  await f.repos.people.update(p.id, { name: 'Işık Yeni', handle: 'newhandle' });
  expect(new Set((await f.repos.search.notes('isik')).map((hit) => hit.noteId))).toEqual(
    new Set([first.id, second.id]),
  );
  expect(await f.repos.search.notes('Oldname')).toEqual([]);
  expect(f.emitted).toHaveLength(1);
});
