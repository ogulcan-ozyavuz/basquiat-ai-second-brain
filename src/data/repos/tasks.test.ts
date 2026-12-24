import { afterEach, beforeEach, expect, test } from 'vitest';
import { makeRepos } from './testkit';
import { createRepos } from './index';
import type { Db } from '../db';
import type { Repos } from './types';
import type { DbChange } from '../types';

let f: { db: Db; repos: Repos; emitted: DbChange[]; close(): void };
let now = 1_800_000_000_000;
beforeEach(async () => {
  now = 1_800_000_000_000;
  f = await makeRepos({ now: () => now });
  await f.db.execute(
    `INSERT INTO people (id,name,handle,color,is_team_member,created_by,created_at,updated_at) VALUES ('team','Team','team','violet',1,'user',0,0),('other','Other','other','azure',0,'user',0,0),('empty','Empty','empty','teal',1,'user',0,0)`,
  );
});
afterEach(() => f.close());
const create = (title: string, assigneeId: string | null = null) =>
  f.repos.tasks.create({ title, assigneeId, createdVia: 'board' });

test('board_mine_never_returns_assigned / board_team_never_returns_unassigned', async () => {
  const mine = await create('Mine');
  const team = await create('Team', 'team');
  expect((await f.repos.tasks.board({ scope: 'mine' })).map((t) => t.id)).toEqual([mine.id]);
  expect((await f.repos.tasks.board({ scope: 'team' })).map((t) => t.id)).toEqual([team.id]);
  expect(await f.repos.tasks.board({ scope: 'team', personIds: ['empty'] })).toEqual([]);
  expect((await f.repos.tasks.get(team.id))?.assignee?.name).toBe('Team');
});
test('create_rejects_non_team_assignee and empty title without writes', async () => {
  await expect(create('Bad', 'other')).rejects.toThrow();
  await expect(create('   ')).rejects.toThrow();
  expect(await f.repos.tasks.board({ scope: 'mine' })).toEqual([]);
  expect(f.emitted).toEqual([]);
});
test('move_between_neighbors_orders_correctly: 100 seeded random moves and reload', async () => {
  const expected: string[] = [];
  for (let i = 0; i < 12; i++) expected.unshift((await create(String(i))).id);
  let seed = 17;
  const rand = (n: number) => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed % n;
  };
  for (let i = 0; i < 100; i++) {
    const [id] = expected.splice(rand(expected.length), 1);
    const at = rand(expected.length + 1);
    await f.repos.tasks.move(id!, {
      status: 'todo',
      afterId: expected[at - 1] ?? null,
      beforeId: expected[at] ?? null,
    });
    expected.splice(at, 0, id!);
    const repos = createRepos({ db: f.db, now: () => now, emit: () => {} });
    const rows = await repos.tasks.board({ scope: 'mine' });
    expect(rows.map((t) => t.id)).toEqual(expected);
    for (let j = 1; j < rows.length; j++) expect(rows[j - 1]!.position < rows[j]!.position).toBe(true);
  }
});
test('dropping between two visible cards works when a filtered-out card sits between them', async () => {
  const [x, hidden, x2, moving] = [await create('X'), await create('Hidden'), await create('X2'), await create('M')];
  // Keys where generateKeyBetween('Zy', 'a0') === 'Zz', the hidden card's key.
  for (const [id, position] of [
    [x.id, 'Zy'],
    [hidden.id, 'Zz'],
    [x2.id, 'a0'],
    [moving.id, 'a1'],
  ] as const)
    await f.db.execute('UPDATE tasks SET position=? WHERE id=?', [position, id]);
  await f.repos.tasks.move(moving.id, { status: 'todo', afterId: x.id, beforeId: x2.id });
  const order = (await f.repos.tasks.board({ scope: 'mine' })).map((t) => t.title);
  expect(order.indexOf('M')).toBe(order.indexOf('X') + 1);
  expect(order.indexOf('M')).toBeLessThan(order.indexOf('X2'));
});
test('move_to_done_sets_completed_at_and_back_clears; status_change_writes_update_row', async () => {
  const t = await create('Task');
  now += 100;
  expect((await f.repos.tasks.move(t.id, { status: 'done' })).completedAt).toBe(now);
  expect((await f.repos.tasks.move(t.id, { status: 'todo' })).completedAt).toBeNull();
  const updates = await f.repos.taskUpdates.list(t.id);
  expect(updates.map((u) => u.kind)).toEqual(['created', 'status', 'status']);
  expect(JSON.parse(updates[1]!.body)).toEqual({ from: 'todo', to: 'done' });
  expect(f.emitted).toHaveLength(3);
});
test('update_assignee_moves_board and logs only changed fields', async () => {
  const t = await create('Task');
  await create('Existing', 'team');
  const moved = await f.repos.tasks.update(t.id, { assigneeId: 'team', dueDate: '2026-12-23', priority: 'high' });
  expect(await f.repos.tasks.board({ scope: 'mine' })).toEqual([]);
  expect((await f.repos.tasks.board({ scope: 'team' }))[0]!.id).toBe(t.id);
  expect(moved.assigneeId).toBe('team');
  expect((await f.repos.taskUpdates.list(t.id)).map((u) => u.kind)).toEqual(['created', 'assignee', 'due', 'priority']);
  await expect(f.repos.tasks.update(t.id, { assigneeId: 'other' })).rejects.toThrow();
  await f.repos.tasks.update(t.id, { assigneeId: null });
  expect((await f.repos.tasks.board({ scope: 'mine' }))[0]!.id).toBe(t.id);
});
test('stale_cleared_by_comment', async () => {
  const t = await create('Task');
  await f.repos.tasks.move(t.id, { status: 'in_progress' });
  now += 8 * 86400000;
  const comment = await f.repos.taskUpdates.addComment(t.id, 'An update');
  expect(comment.body).toBe('An update');
  expect((await f.repos.tasks.get(t.id))?.lastActivityAt).toBe(now);
  expect(f.emitted.at(-1)?.tables).toEqual(expect.arrayContaining(['tasks', 'task_updates']));
});
test('team_stats_counts_open_blocked_overdue and excludes deleted', async () => {
  const t = await create('Late', 'team');
  await f.repos.tasks.update(t.id, { dueDate: '2026-12-23' });
  await f.repos.tasks.move(t.id, { status: 'blocked' });
  const done = await create('Done', 'team');
  await f.repos.tasks.move(done.id, { status: 'done' });
  const removed = await create('Removed', 'team');
  await f.repos.tasks.remove(removed.id);
  expect(await f.repos.tasks.teamStats('2026-12-24')).toEqual(
    expect.arrayContaining([
      { personId: 'team', open: 1, blocked: 1, overdue: 1 },
      { personId: 'empty', open: 0, blocked: 0, overdue: 0 },
    ]),
  );
  expect(await f.repos.tasks.get(removed.id)).toBeNull();
  await f.repos.tasks.restore(removed.id);
  expect(await f.repos.tasks.get(removed.id)).not.toBeNull();
});
test('done_within_days_and_older_count', async () => {
  const old = await create('Old');
  await f.repos.tasks.move(old.id, { status: 'done' });
  now += 8 * 86400000;
  const recent = await create('Recent');
  await f.repos.tasks.move(recent.id, { status: 'done' });
  expect((await f.repos.tasks.board({ scope: 'mine' })).map((t) => t.id)).toEqual([recent.id]);
  expect(await f.repos.tasks.olderDoneCount({ scope: 'mine' }, 7)).toBe(1);
  expect(await f.repos.tasks.board({ scope: 'mine' }, { doneWithinDays: null })).toHaveLength(2);
});
test('due filters and AI scope exclude trash and private source notes', async () => {
  const t = await create('Late');
  await f.repos.tasks.update(t.id, { dueDate: '2026-12-23' });
  const today = await create('Today');
  await f.repos.tasks.update(today.id, { dueDate: '2026-12-24' });
  expect(
    (await f.repos.tasks.board({ scope: 'mine' }, { due: 'overdue', today: '2026-12-24' })).map((t) => t.id),
  ).toEqual([t.id]);
  expect(
    (await f.repos.tasks.board({ scope: 'mine' }, { due: 'today', today: '2026-12-24' })).map((t) => t.id),
  ).toEqual([today.id]);
  expect((await f.repos.tasks.queryForAi({ assignee: 'me', dueBefore: '2026-12-24' })).map((t) => t.id)).toEqual([
    t.id,
  ]);
  await f.db.execute(
    `INSERT INTO notes (id,source,content_hash,ai_excluded,created_at,updated_at) VALUES ('private','editor','x',1,0,0)`,
  );
  const privateTask = await f.repos.tasks.create({
    title: 'Private source',
    sourceNoteId: 'private',
    createdVia: 'note',
  });
  expect((await f.repos.tasks.queryForAi({})).map((t) => t.id)).not.toContain(privateTask.id);
});

test('concurrent creates keep unique top positions and restoration avoids reused positions', async () => {
  const tasks = await Promise.all(Array.from({ length: 20 }, (_, i) => create(`Concurrent ${i}`)));
  const board = await f.repos.tasks.board({ scope: 'mine' });
  expect(new Set(board.map((t) => t.position)).size).toBe(20);
  expect(board.map((t) => t.id)).toEqual(tasks.map((t) => t.id).reverse());
  await f.repos.tasks.remove(board[0]!.id);
  await create('Replacement');
  await f.repos.tasks.restore(board[0]!.id);
  const restored = await f.repos.tasks.board({ scope: 'mine' });
  expect(new Set(restored.map((t) => t.position)).size).toBe(21);
});

test('invalid cross-column neighbors and failed create leave no partial writes', async () => {
  const a = await create('Mine');
  const b = await create('Team', 'team');
  const count = f.emitted.length;
  await expect(f.repos.tasks.move(a.id, { status: 'todo', beforeId: b.id })).rejects.toThrow();
  await expect(
    f.repos.tasks.create({ title: 'Broken reference', projectId: 'missing', createdVia: 'board' }),
  ).rejects.toThrow();
  expect(f.emitted).toHaveLength(count);
  expect((await f.repos.taskUpdates.list(a.id)).map((u) => u.kind)).toEqual(['created']);
});
