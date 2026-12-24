import { expect, it } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createNodeDb } from '../../data/drivers/node';
import { migrate } from '../../data/migrate';
import { createRepos } from '../../data/repos';
import { makeRepos } from '../../data/repos/testkit';
import { persistBoardDrop } from './useBoardDnd';
it('drag_reorder_survives_closing_and_reopening_sqlite', async () => {
  const directory = mkdtempSync(join(tmpdir(), 'basquiat-board-'));
  const path = join(directory, 'tasks.sqlite');
  let db = createNodeDb(path);
  try {
    await migrate(db);
    const repos = createRepos({ db, now: Date.now, emit: () => {} });
    const a = await repos.tasks.create({ title: 'First', createdVia: 'board' });
    const b = await repos.tasks.create({ title: 'Second', createdVia: 'board' });
    await persistBoardDrop(repos, await repos.tasks.board({ scope: 'mine' }), a.id, b.id, 'status');
    db.close();
    db = createNodeDb(path);
    const reopened = createRepos({ db, now: Date.now, emit: () => {} });
    expect((await reopened.tasks.board({ scope: 'mine' })).map((t) => t.title)).toEqual(['First', 'Second']);
  } finally {
    db.close();
    rmSync(directory, { recursive: true, force: true });
  }
});
it('dropping_on_an_empty_person_column_reassigns_without_changing_status', async () => {
  const f = await makeRepos();
  try {
    const a = await f.repos.people.create({ name: 'A', isTeamMember: true, createdBy: 'user' });
    const b = await f.repos.people.create({ name: 'B', isTeamMember: true, createdBy: 'user' });
    const task = await f.repos.tasks.create({
      title: 'Delegate',
      status: 'blocked',
      assigneeId: a.id,
      createdVia: 'board',
    });
    await persistBoardDrop(f.repos, await f.repos.tasks.board({ scope: 'team' }), task.id, `column:${b.id}`, 'person');
    expect(await f.repos.tasks.get(task.id)).toMatchObject({ assigneeId: b.id, status: 'blocked' });
    expect((await f.repos.taskUpdates.list(task.id)).map((u) => u.kind)).toEqual(['created', 'assignee']);
  } finally {
    f.close();
  }
});
it('team_status_drop_keeps_assignee_and_uses_only_valid_neighbors', async () => {
  const f = await makeRepos();
  try {
    const a = await f.repos.people.create({ name: 'A', isTeamMember: true, createdBy: 'user' });
    const b = await f.repos.people.create({ name: 'B', isTeamMember: true, createdBy: 'user' });
    const task = await f.repos.tasks.create({ title: 'A task', assigneeId: a.id, createdVia: 'board' });
    const target = await f.repos.tasks.create({
      title: 'B task',
      assigneeId: b.id,
      status: 'done',
      createdVia: 'board',
    });
    await persistBoardDrop(f.repos, await f.repos.tasks.board({ scope: 'team' }), task.id, target.id, 'status');
    expect(await f.repos.tasks.get(task.id)).toMatchObject({
      assigneeId: a.id,
      status: 'done',
      completedAt: expect.any(Number),
    });
    await persistBoardDrop(f.repos, await f.repos.tasks.board({ scope: 'team' }), task.id, 'column:todo', 'status');
    expect(await f.repos.tasks.get(task.id)).toMatchObject({ completedAt: null, status: 'todo' });
  } finally {
    f.close();
  }
});
