import type { ActionItem } from '../types';
import type { ActionItemsRepo, RepoContext } from './types';
import { prepareTaskCreation, taskWrite } from './tasks';

const columns = `a.id, a.note_id AS noteId, a.title, a.assignee_person_id AS assigneePersonId,
  a.due_date AS dueDate, a.state, a.task_id AS taskId, a.created_at AS createdAt`;

export function createActionItemsRepo(ctx: RepoContext): ActionItemsRepo {
  return {
    listForNote(noteId) {
      return ctx.db.select<ActionItem>(
        `SELECT ${columns} FROM action_items a JOIN notes n ON n.id = a.note_id
        WHERE a.note_id = ? AND n.deleted_at IS NULL ORDER BY a.created_at, a.rowid`,
        [noteId],
      );
    },
    convert(id, opts = {}) {
      return taskWrite(ctx.db, async () => {
        const [item] = await ctx.db.select<ActionItem & { projectId: string | null }>(
          `SELECT ${columns}, n.project_id AS projectId FROM action_items a JOIN notes n ON n.id = a.note_id
           WHERE a.id = ? AND a.state = 'open' AND n.deleted_at IS NULL`,
          [id],
        );
        if (!item) throw new Error('Open action item not found');
        let assigneeId = opts.assigneeId;
        if (assigneeId === undefined) {
          const [team] = await ctx.db.select<{ id: string }>(
            'SELECT id FROM people WHERE id = ? AND is_team_member = 1 AND archived_at IS NULL',
            [item.assigneePersonId],
          );
          assigneeId = team?.id ?? null;
        }
        const { task, statements } = await prepareTaskCreation(ctx, {
          title: item.title,
          assigneeId,
          dueDate: item.dueDate,
          projectId: item.projectId,
          sourceNoteId: item.noteId,
          createdVia: 'note',
        });
        await ctx.db.batch([
          // A concurrent conversion must roll back instead of creating a second task.
          {
            sql: `UPDATE action_items SET state = CASE WHEN state = 'open' THEN 'converted' ELSE NULL END WHERE id = ?`,
            params: [id],
          },
          ...statements,
          { sql: 'UPDATE action_items SET task_id = ? WHERE id = ?', params: [task.id, id] },
        ]);
        ctx.emit({ tables: ['tasks', 'task_updates', 'action_items'], ids: [task.id, id, item.noteId] });
        return task;
      });
    },
    async dismiss(id) {
      const result = await ctx.db.execute(
        "UPDATE action_items SET state = 'dismissed' WHERE id = ? AND state = 'open'",
        [id],
      );
      if (result.changes) ctx.emit({ tables: ['action_items'], ids: [id] });
    },
  };
}
