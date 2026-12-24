// Test driver: better-sqlite3 (in-memory by default). Used by Vitest only.
import Database from 'better-sqlite3';
import type { Db, ExecResult, SqlValue, Statement } from '../db';

const toSqlite = (params: SqlValue[] = []) => params.map((p) => (typeof p === 'boolean' ? (p ? 1 : 0) : p));

/** Param-less SQL containing several statements (migration scripts) must go through exec(). */
const isScript = (sql: string, params?: SqlValue[]) => !params?.length && sql.trim().replace(/;\s*$/, '').includes(';');

export function createNodeDb(filename = ':memory:'): Db & { close(): void } {
  const sqlite = new Database(filename);
  sqlite.pragma('journal_mode = WAL');
  sqlite.pragma('foreign_keys = ON');

  const run = (sql: string, params?: SqlValue[]): ExecResult => {
    const info = sqlite.prepare(sql).run(...toSqlite(params));
    return { changes: info.changes, lastInsertRowid: Number(info.lastInsertRowid) };
  };

  return {
    async select<T>(sql: string, params?: SqlValue[]) {
      return sqlite.prepare(sql).all(...toSqlite(params)) as T[];
    },
    async execute(sql, params) {
      if (isScript(sql, params)) {
        sqlite.exec(sql);
        return { changes: 0, lastInsertRowid: 0 };
      }
      return run(sql, params);
    },
    async batch(statements: Statement[]) {
      sqlite.transaction(() => {
        for (const s of statements) {
          if (isScript(s.sql, s.params)) sqlite.exec(s.sql);
          else run(s.sql, s.params);
        }
      })();
    },
    close: () => sqlite.close(),
  };
}
