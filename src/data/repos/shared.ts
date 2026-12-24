// Helpers shared by repositories owned by different modules. Keep this file small.
import type { Statement } from '../db';
import { newId } from '../../lib/ids';
import type { AiJobKind, Id, Millis } from '../types';

/** Idempotent job insert (the partial unique index on queued/running jobs makes duplicates a no-op). */
export function enqueueJobStatement(kind: AiJobKind, targetId: Id, runAfter: Millis, now: Millis): Statement {
  return {
    sql: `INSERT OR IGNORE INTO ai_jobs (id, kind, target_id, status, attempts, run_after, created_at, updated_at)
          VALUES (?, ?, ?, 'queued', 0, ?, ?, ?)`,
    params: [newId(), kind, targetId, runAfter, now, now],
  };
}

/** Placeholder for repositories not implemented yet. Every method call throws with its name. */
export function pendingRepo<T extends object>(name: string): T {
  return new Proxy({} as T, {
    get: (_target, prop) => () => {
      throw new Error(`repos.${name}.${String(prop)} is not implemented yet`);
    },
  });
}
