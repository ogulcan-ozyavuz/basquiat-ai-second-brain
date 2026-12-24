import { enqueueJobStatement } from './shared';
import type { AiJob } from '../types';
import type { JobsRepo, RepoContext } from './types';

const columns = `id, kind, target_id AS targetId, status, attempts, run_after AS runAfter,
  last_error AS lastError, created_at AS createdAt, updated_at AS updatedAt`;

export function createJobsRepo(ctx: RepoContext): JobsRepo {
  const { db } = ctx;
  return {
    async enqueue(kind, targetId, runAfter) {
      const now = ctx.now();
      const statement = enqueueJobStatement(kind, targetId, runAfter ?? now, now);
      const result = await db.execute(statement.sql, statement.params);
      if (result.changes) ctx.emit({ tables: ['ai_jobs'], ids: [targetId] });
    },
    async claimNext(now) {
      // Selection and claim are one SQLite statement: concurrent workers cannot claim the same job.
      const [job] = await db.select<AiJob>(
        `UPDATE ai_jobs SET status = 'running', attempts = attempts + 1, updated_at = ?
        WHERE id = (SELECT id FROM ai_jobs WHERE status = 'queued' AND run_after <= ?
          ORDER BY CASE kind WHEN 'classify' THEN 0 WHEN 'link' THEN 1 ELSE 2 END, created_at, rowid LIMIT 1)
        RETURNING ${columns}`,
        [now, now],
      );
      if (job) ctx.emit({ tables: ['ai_jobs'], ids: [job.id, job.targetId] });
      return job ?? null;
    },
    async complete(id) {
      const result = await db.execute(
        "UPDATE ai_jobs SET status = 'done', last_error = NULL, updated_at = ? WHERE id = ? AND status = 'running'",
        [ctx.now(), id],
      );
      if (result.changes) ctx.emit({ tables: ['ai_jobs'], ids: [id] });
    },
    async fail(id, error, retryAt) {
      const result = await db.execute(
        `UPDATE ai_jobs SET status = ?, last_error = ?, run_after = COALESCE(?, run_after),
        updated_at = ? WHERE id = ? AND status = 'running'`,
        [retryAt === null ? 'failed' : 'queued', error, retryAt, ctx.now(), id],
      );
      if (result.changes) ctx.emit({ tables: ['ai_jobs'], ids: [id] });
    },
    async recoverStuck(olderThan) {
      const rows = await db.select<{ id: string }>(
        `UPDATE ai_jobs SET status = 'queued', updated_at = ?
        WHERE status = 'running' AND updated_at < ? RETURNING id`,
        [ctx.now(), olderThan],
      );
      if (rows.length) ctx.emit({ tables: ['ai_jobs'], ids: rows.map((row) => row.id) });
      return rows.length;
    },
    async cancelForTarget(targetId) {
      const result = await db.execute("DELETE FROM ai_jobs WHERE target_id = ? AND status IN ('queued','running')", [
        targetId,
      ]);
      if (result.changes) ctx.emit({ tables: ['ai_jobs'], ids: [targetId] });
    },
    async counts() {
      const rows = await db.select<{ status: AiJob['status']; count: number }>(
        'SELECT status, COUNT(*) AS count FROM ai_jobs GROUP BY status',
      );
      const counts = { queued: 0, running: 0, failed: 0 };
      for (const row of rows) if (row.status !== 'done') counts[row.status] = row.count;
      return counts;
    },
  };
}
