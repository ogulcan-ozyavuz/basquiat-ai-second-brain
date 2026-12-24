import type { Db } from '../db';
import { invokeNative } from '../../platform/invoke';

export function createTauriDb(): Db {
  return {
    select: (sql, params = []) => invokeNative('db_select', { sql, params }),
    async execute(sql, params = []) {
      const result = await invokeNative<{ changes: number; last_insert_rowid: number }>('db_execute', { sql, params });
      return { changes: result.changes, lastInsertRowid: result.last_insert_rowid };
    },
    batch: (statements) => invokeNative('db_batch', { statements }),
  };
}
