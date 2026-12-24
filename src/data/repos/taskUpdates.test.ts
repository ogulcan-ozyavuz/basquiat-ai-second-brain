import { expect, test } from 'vitest';
import { makeRepos } from './testkit';
test('comments reject empty or deleted tasks without emitting or appending updates', async () => {
  const f = await makeRepos();
  try {
    const task = await f.repos.tasks.create({ title: 'Task', createdVia: 'board' });
    await expect(f.repos.taskUpdates.addComment(task.id, '  ')).rejects.toThrow();
    await f.repos.tasks.remove(task.id);
    const count = f.emitted.length;
    await expect(f.repos.taskUpdates.addComment(task.id, 'No longer live')).rejects.toThrow();
    expect(await f.repos.taskUpdates.list(task.id)).toEqual([]);
    expect(await f.db.select('SELECT COUNT(*) AS count FROM task_updates WHERE task_id = ?', [task.id])).toEqual([
      { count: 1 },
    ]);
    expect(f.emitted).toHaveLength(count);
  } finally {
    f.close();
  }
});
