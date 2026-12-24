import { generateKeyBetween } from 'fractional-indexing';
import { newId } from '../../lib/ids';
import type { Db, SqlValue, Statement } from '../db';
import type { Task, TaskCard, TaskUpdateKind } from '../types';
import type { BoardScope, CreateTaskInput, TasksRepo, RepoContext } from './types';

const taskColumns = `t.id, t.title, t.body_md AS bodyMd, t.status, t.position,
  t.assignee_id AS assigneeId, t.project_id AS projectId, t.source_note_id AS sourceNoteId,
  t.due_date AS dueDate, t.priority, t.created_via AS createdVia, t.created_at AS createdAt,
  t.updated_at AS updatedAt, t.last_activity_at AS lastActivityAt,
  t.completed_at AS completedAt, t.deleted_at AS deletedAt`;
const cardSelect = `SELECT ${taskColumns},
  p.name AS projectName, p.color AS projectColor,
  CASE WHEN n.deleted_at IS NULL THEN n.title ELSE NULL END AS sourceNoteTitle,
  CASE WHEN a.id IS NULL THEN NULL ELSE json_object('id', a.id, 'name', a.name,
    'handle', a.handle, 'color', a.color) END AS assignee,
  (SELECT COUNT(*) FROM task_updates u WHERE u.task_id = t.id) AS updateCount
  FROM tasks t LEFT JOIN projects p ON p.id = t.project_id
  LEFT JOIN people a ON a.id = t.assignee_id LEFT JOIN notes n ON n.id = t.source_note_id`;
const order = ` ORDER BY CASE t.status WHEN 'todo' THEN 0 WHEN 'in_progress' THEN 1 WHEN 'blocked' THEN 2 ELSE 3 END, t.position, t.id`;
type CardRow = Omit<TaskCard, 'assignee'> & { assignee: string | null };

// Serialize read/compute/write ordering on a shared connection, including action-item conversion.
const writes = new WeakMap<Db, Promise<unknown>>();
export function taskWrite<T>(db: Db, run: () => Promise<T>): Promise<T> {
  const next = (writes.get(db) ?? Promise.resolve()).then(run, run);
  writes.set(
    db,
    next.then(
      () => undefined,
      () => undefined,
    ),
  );
  return next;
}

export async function requireAssignee(ctx: RepoContext, id: string | null) {
  if (id === null) return;
  const [person] = await ctx.db.select(
    `SELECT id FROM people WHERE id = ? AND is_team_member = 1 AND archived_at IS NULL`,
    [id],
  );
  if (!person) throw new Error('Assignee must be an active team member');
}

export function taskUpdateStatement(taskId: string, kind: TaskUpdateKind, body: string, now: number): Statement {
  return {
    sql: 'INSERT INTO task_updates (id, task_id, kind, body, created_at) VALUES (?, ?, ?, ?, ?)',
    params: [newId(), taskId, kind, body, now],
  };
}

async function topPosition(ctx: RepoContext, assignee: string | null, status: string, exclude: string | null = null) {
  const [row] = await ctx.db.select<{ position: string }>(
    'SELECT position FROM tasks WHERE assignee_id IS ? AND status = ? AND deleted_at IS NULL AND id IS NOT ? ORDER BY position LIMIT 1',
    [assignee, status, exclude],
  );
  return generateKeyBetween(null, row?.position ?? null);
}

export interface TaskCreation {
  task: Task;
  statements: Statement[];
}
export async function prepareTaskCreation(ctx: RepoContext, input: CreateTaskInput): Promise<TaskCreation> {
  const title = input.title.trim();
  if (!title) throw new Error('Task title is required');
  const assigneeId = input.assigneeId ?? null;
  await requireAssignee(ctx, assigneeId);
  const now = ctx.now();
  const status = input.status ?? 'todo';
  const task: Task = {
    id: newId(),
    title,
    bodyMd: input.bodyMd ?? '',
    status,
    position: await topPosition(ctx, assigneeId, status),
    assigneeId,
    projectId: input.projectId ?? null,
    sourceNoteId: input.sourceNoteId ?? null,
    dueDate: input.dueDate ?? null,
    priority: input.priority ?? 'normal',
    createdVia: input.createdVia,
    createdAt: now,
    updatedAt: now,
    lastActivityAt: now,
    completedAt: status === 'done' ? now : null,
    deletedAt: null,
  };
  return {
    task,
    statements: [
      {
        sql: `INSERT INTO tasks (id,title,body_md,status,position,assignee_id,project_id,source_note_id,due_date,priority,created_via,created_at,updated_at,last_activity_at,completed_at)
      VALUES (?,?,?,?, CASE WHEN EXISTS (SELECT 1 FROM tasks WHERE assignee_id IS ? AND status = ? AND position = ? AND deleted_at IS NULL) THEN NULL ELSE ? END,?,?,?,?,?,?,?,?,?,?)`,
        params: [
          task.id,
          title,
          task.bodyMd,
          status,
          assigneeId,
          status,
          task.position,
          task.position,
          assigneeId,
          task.projectId,
          task.sourceNoteId,
          task.dueDate,
          task.priority,
          task.createdVia,
          now,
          now,
          now,
          task.completedAt,
        ],
      },
      taskUpdateStatement(task.id, 'created', JSON.stringify({ from: null, to: title }), now),
    ],
  };
}

function scopeWhere(scope: BoardScope, params: SqlValue[]) {
  if (scope.scope === 'mine') return 't.assignee_id IS NULL';
  if (!scope.personIds?.length) return 't.assignee_id IS NOT NULL';
  params.push(...scope.personIds);
  return `t.assignee_id IS NOT NULL AND t.assignee_id IN (${scope.personIds.map(() => '?').join(',')})`;
}

export function createTasksRepo(ctx: RepoContext): TasksRepo {
  const { db } = ctx;
  async function cards(where: string, params: SqlValue[] = []): Promise<TaskCard[]> {
    const rows = await db.select<CardRow>(`${cardSelect} WHERE t.deleted_at IS NULL AND ${where}${order}`, params);
    return rows.map((row) => ({ ...row, assignee: row.assignee === null ? null : JSON.parse(row.assignee) }));
  }
  async function required(id: string): Promise<Task> {
    const [task] = await db.select<Task>(`SELECT ${taskColumns} FROM tasks t WHERE t.id = ? AND t.deleted_at IS NULL`, [
      id,
    ]);
    if (!task) throw new Error('Task not found');
    return task;
  }
  return {
    create(input) {
      return taskWrite(db, async () => {
        const { task, statements } = await prepareTaskCreation(ctx, input);
        await db.batch(statements);
        ctx.emit({ tables: ['tasks', 'task_updates'], ids: [task.id] });
        return task;
      });
    },
    async get(id) {
      return (await cards('t.id = ?', [id]))[0] ?? null;
    },
    update(id, patch) {
      return taskWrite(db, async () => {
        const old = await required(id);
        const next = { ...old };
        const fields = {
          title: 'title',
          bodyMd: 'body_md',
          assigneeId: 'assignee_id',
          projectId: 'project_id',
          dueDate: 'due_date',
          priority: 'priority',
        } as const;
        const sets: string[] = [];
        const params: SqlValue[] = [];
        const updates: Statement[] = [];
        const now = ctx.now();
        for (const key of Object.keys(fields) as Array<keyof typeof fields>) {
          let value = patch[key];
          if (value === undefined || value === old[key]) continue;
          if (key === 'title') {
            value = (value as string).trim();
            if (!value) throw new Error('Task title is required');
          }
          if (key === 'assigneeId') await requireAssignee(ctx, value as string | null);
          sets.push(`${fields[key]} = ?`);
          params.push(value);
          Object.assign(next, { [key]: value });
          const kind =
            key === 'assigneeId' ? 'assignee' : key === 'dueDate' ? 'due' : key === 'priority' ? 'priority' : null;
          if (kind) updates.push(taskUpdateStatement(id, kind, JSON.stringify({ from: old[key], to: value }), now));
        }
        if (!sets.length) return old;
        if (next.assigneeId !== old.assigneeId) {
          next.position = await topPosition(ctx, next.assigneeId, old.status, id);
          sets.push('position = ?');
          params.push(next.position);
        }
        next.updatedAt = now;
        next.lastActivityAt = now;
        await db.batch([
          {
            sql: `UPDATE tasks SET ${sets.join(',')}, updated_at = ?, last_activity_at = ? WHERE id = ?`,
            params: [...params, now, now, id],
          },
          ...updates,
        ]);
        ctx.emit({ tables: updates.length ? ['tasks', 'task_updates'] : ['tasks'], ids: [id] });
        return next;
      });
    },
    move(id, to) {
      return taskWrite(db, async () => {
        const old = await required(id);
        async function neighbor(neighborId: string | null | undefined) {
          if (!neighborId) return null;
          const task = await required(neighborId);
          if (task.id === id || task.assigneeId !== old.assigneeId || task.status !== to.status)
            throw new Error('Neighbor is outside the destination column');
          return task.position;
        }
        let lower = await neighbor(to.afterId);
        let upper = await neighbor(to.beforeId);
        if (lower !== null && upper !== null && lower >= upper) throw new Error('Neighbors are out of order');
        // Neighbors come from a possibly filtered board (project/due filters, Done's 7-day window); a hidden
        // card between them can own the key generateKeyBetween would pick. Bound by the full column instead:
        // right after `lower` (or right before `upper` when dropping at the top).
        const bucket = 'assignee_id IS ? AND status = ? AND id <> ? AND deleted_at IS NULL';
        if (lower !== null) {
          const [next] = await db.select<{ position: string }>(
            `SELECT position FROM tasks WHERE ${bucket} AND position > ? ORDER BY position LIMIT 1`,
            [old.assigneeId, to.status, id, lower],
          );
          if (next && (upper === null || next.position < upper)) upper = next.position;
        } else if (upper !== null) {
          const [previous] = await db.select<{ position: string }>(
            `SELECT position FROM tasks WHERE ${bucket} AND position < ? ORDER BY position DESC LIMIT 1`,
            [old.assigneeId, to.status, id, upper],
          );
          if (previous) lower = previous.position;
        }
        const position =
          lower === null && upper === null
            ? await topPosition(ctx, old.assigneeId, to.status, id)
            : generateKeyBetween(lower, upper);
        const now = ctx.now();
        const completedAt = to.status === 'done' ? (old.completedAt ?? now) : null;
        const statements: Statement[] = [
          {
            sql: `UPDATE tasks SET status = ?, position = CASE WHEN EXISTS
            (SELECT 1 FROM tasks WHERE assignee_id IS ? AND status = ? AND position = ? AND id <> ? AND deleted_at IS NULL)
            THEN NULL ELSE ? END, completed_at = ?, updated_at = ?, last_activity_at = ? WHERE id = ?`,
            params: [to.status, old.assigneeId, to.status, position, id, position, completedAt, now, now, id],
          },
        ];
        if (old.status !== to.status)
          statements.push(taskUpdateStatement(id, 'status', JSON.stringify({ from: old.status, to: to.status }), now));
        await db.batch(statements);
        ctx.emit({ tables: statements.length > 1 ? ['tasks', 'task_updates'] : ['tasks'], ids: [id] });
        return { ...old, status: to.status, position, completedAt, updatedAt: now, lastActivityAt: now };
      });
    },
    async remove(id) {
      const now = ctx.now();
      const result = await db.execute(
        'UPDATE tasks SET deleted_at = ?, updated_at = ? WHERE id = ? AND deleted_at IS NULL',
        [now, now, id],
      );
      if (result.changes) ctx.emit({ tables: ['tasks'], ids: [id] });
    },
    restore(id) {
      return taskWrite(db, async () => {
        const [task] = await db.select<Task>(
          `SELECT ${taskColumns} FROM tasks t WHERE t.id = ? AND t.deleted_at IS NOT NULL`,
          [id],
        );
        if (!task) return;
        await requireAssignee(ctx, task.assigneeId);
        const position = await topPosition(ctx, task.assigneeId, task.status);
        await db.execute('UPDATE tasks SET deleted_at = NULL, position = ?, updated_at = ? WHERE id = ?', [
          position,
          ctx.now(),
          id,
        ]);
        ctx.emit({ tables: ['tasks'], ids: [id] });
      });
    },
    async board(scope, filter = {}) {
      const params: SqlValue[] = [];
      const where = [scopeWhere(scope, params)];
      if (filter.projectId) {
        where.push('t.project_id = ?');
        params.push(filter.projectId);
      }
      const days = filter.doneWithinDays === undefined ? 7 : filter.doneWithinDays;
      if (days !== null) {
        where.push("(t.status <> 'done' OR t.completed_at >= ?)");
        params.push(ctx.now() - days * 86400000);
      }
      if (filter.due) {
        const date = new Date(ctx.now());
        const today =
          filter.today ??
          `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
        where.push("t.status <> 'done'");
        if (filter.due === 'overdue') {
          where.push('t.due_date < ?');
          params.push(today);
        } else if (filter.due === 'today') {
          where.push('t.due_date = ?');
          params.push(today);
        } else {
          const end = new Date(`${today}T12:00:00Z`);
          end.setUTCDate(end.getUTCDate() + ((7 - end.getUTCDay()) % 7));
          where.push('t.due_date BETWEEN ? AND ?');
          params.push(today, end.toISOString().slice(0, 10));
        }
      }
      return cards(where.join(' AND '), params);
    },
    async olderDoneCount(scope, withinDays) {
      const params: SqlValue[] = [];
      const scopeSql = scopeWhere(scope, params);
      const [row] = await db.select<{ count: number }>(
        `SELECT COUNT(*) AS count FROM tasks t WHERE t.deleted_at IS NULL AND ${scopeSql} AND t.status = 'done' AND (t.completed_at < ? OR t.completed_at IS NULL)`,
        [...params, ctx.now() - withinDays * 86400000],
      );
      return row!.count;
    },
    queryForAi(filter) {
      const where = ['(t.source_note_id IS NULL OR (n.id IS NOT NULL AND n.deleted_at IS NULL AND n.ai_excluded = 0))'];
      const params: SqlValue[] = [];
      if (filter.assignee !== undefined) {
        where.push('t.assignee_id IS ?');
        params.push(filter.assignee === 'me' ? null : filter.assignee);
      }
      if (filter.status) {
        where.push('t.status = ?');
        params.push(filter.status);
      }
      if (filter.projectId) {
        where.push('t.project_id = ?');
        params.push(filter.projectId);
      }
      if (filter.dueBefore) {
        where.push('t.due_date < ?');
        params.push(filter.dueBefore);
      }
      return cards(where.join(' AND '), params);
    },
    teamStats(today) {
      return db.select(
        `SELECT p.id AS personId,
        SUM(CASE WHEN t.status <> 'done' THEN 1 ELSE 0 END) AS open,
        SUM(CASE WHEN t.status = 'blocked' THEN 1 ELSE 0 END) AS blocked,
        SUM(CASE WHEN t.status <> 'done' AND t.due_date < ? THEN 1 ELSE 0 END) AS overdue
        FROM people p LEFT JOIN tasks t ON t.assignee_id = p.id AND t.deleted_at IS NULL
        WHERE p.is_team_member = 1 AND p.archived_at IS NULL GROUP BY p.id ORDER BY p.name, p.id`,
        [today],
      );
    },
  };
}
