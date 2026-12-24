import sqlite3InitModule from '@sqlite.org/sqlite-wasm';
import type { Db, ExecResult, SqlValue } from '../db';
import { migrate, MIGRATIONS } from '../migrate';
import { seedDemoData } from '../../dev/seed';

/** Main-thread in-memory SQLite: no OPFS, workers, or isolation headers. */
export async function createWebDb(opts: { seed: boolean }): Promise<Db> {
  const sqlite3 = await sqlite3InitModule();
  const sqlite = new sqlite3.oo1.DB(':memory:', 'c');
  const bind = (params: SqlValue[] = []) => params.map((p) => (typeof p === 'boolean' ? Number(p) : p));
  const run = (sql: string, params?: SqlValue[]): ExecResult => {
    const script = !params?.length && sql.trim().replace(/;\s*$/, '').includes(';');
    if (script) {
      sqlite.exec(sql);
      return { changes: 0, lastInsertRowid: 0 };
    }
    const statement = sqlite.prepare(sql);
    try {
      if (params?.length) statement.bind(bind(params));
      while (statement.step()) {
        /* Drain RETURNING rows for execute. */
      }
    } finally {
      statement.finalize();
    }
    return {
      changes: Number(sqlite.changes()),
      lastInsertRowid: Number(sqlite.selectValue('SELECT last_insert_rowid()')),
    };
  };
  const db: Db = {
    async select<T>(sql: string, params?: SqlValue[]) {
      return sqlite.exec({
        sql,
        ...(params?.length ? { bind: bind(params) } : {}),
        rowMode: 'object',
        returnValue: 'resultRows',
      }) as T[];
    },
    async execute(sql, params) {
      return run(sql, params);
    },
    async batch(statements) {
      sqlite.exec('BEGIN IMMEDIATE');
      try {
        for (const statement of statements) run(statement.sql, statement.params);
        sqlite.exec('COMMIT');
      } catch (error) {
        sqlite.exec('ROLLBACK');
        throw error;
      }
    },
  };
  try {
    sqlite.exec('PRAGMA foreign_keys=ON; PRAGMA journal_mode=WAL;');
    const modules = sqlite.exec({ sql: 'PRAGMA module_list', rowMode: 'object', returnValue: 'resultRows' });
    const fts5 = modules.some((m) => m.name === 'fts5');
    // Keep normalized columns and repository writes identical when a platform
    // build omits FTS5. Search detects this ordinary table and uses LIKE.
    const migrations = fts5
      ? MIGRATIONS
      : MIGRATIONS.map((m) => ({
          ...m,
          sql: m.sql.replace(
            /CREATE VIRTUAL TABLE notes_fts USING fts5\([\s\S]*?\);/,
            'CREATE TABLE notes_fts (note_id TEXT PRIMARY KEY,title TEXT,body TEXT,topics TEXT,people TEXT);',
          ),
        }));
    await migrate(db, migrations);
    if (opts.seed) await seedDemoData(db);
    return db;
  } catch (error) {
    sqlite.close();
    throw error;
  }
}
