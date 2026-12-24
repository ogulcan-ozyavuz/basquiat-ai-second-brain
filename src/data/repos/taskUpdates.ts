import { newId } from '../../lib/ids';
import type { TaskUpdate } from '../types';
import type { TaskUpdatesRepo, RepoContext } from './types';
import { taskWrite } from './tasks';

export function createTaskUpdatesRepo(ctx: RepoContext): TaskUpdatesRepo {
  return {
    list(taskId) {
      return ctx.db.select<TaskUpdate>(
        `SELECT u.id, u.task_id AS taskId, u.kind, u.body, u.created_at AS createdAt
        FROM task_updates u JOIN tasks t ON t.id = u.task_id
        WHERE u.task_id = ? AND t.deleted_at IS NULL ORDER BY u.created_at, u.rowid`,
        [taskId],
      );
    },
    addComment(taskId, bodyMd) {
      return taskWrite(ctx.db, async () => {
        if (!bodyMd.trim()) throw new Error('Comment is required');
        const [task] = await ctx.db.select('SELECT id FROM tasks WHERE id = ? AND deleted_at IS NULL', [taskId]);
        if (!task) throw new Error('Task not found');
        const now = ctx.now();
        const update: TaskUpdate = { id: newId(), taskId, kind: 'comment', body: bodyMd, createdAt: now };
        await ctx.db.batch([
          {
            sql: 'INSERT INTO task_updates (id, task_id, kind, body, created_at) VALUES (?, ?, ?, ?, ?)',
            params: [update.id, taskId, 'comment', bodyMd, now],
          },
          { sql: 'UPDATE tasks SET last_activity_at = ?, updated_at = ? WHERE id = ?', params: [now, now, taskId] },
        ]);
        ctx.emit({ tables: ['task_updates', 'tasks'], ids: [taskId, update.id] });
        return update;
      });
    },
  };
}
