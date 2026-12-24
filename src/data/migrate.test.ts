import { describe, expect, it } from 'vitest';
import { createNodeDb } from './drivers/node';
import { migrate, MIGRATIONS } from './migrate';

const LATEST = Math.max(...MIGRATIONS.map((m) => m.version));

describe('migrate', () => {
  it('creates the schema once and is idempotent', async () => {
    const db = createNodeDb();
    expect(await migrate(db)).toBe(LATEST);
    expect(await migrate(db)).toBe(LATEST);
    const tables = await db.select<{ name: string }>(
      "SELECT name FROM sqlite_master WHERE type = 'table' AND name IN ('notes', 'tasks', 'notes_fts', 'ai_jobs') ORDER BY name",
    );
    expect(tables.map((t) => t.name)).toEqual(['ai_jobs', 'notes', 'notes_fts', 'tasks']);
  });

  it('rolls back a failing migration and keeps the previous version', async () => {
    const db = createNodeDb();
    await migrate(db);
    await expect(
      migrate(db, [{ version: LATEST + 1, sql: 'CREATE TABLE ok_table (id TEXT); CREATE TABLE broken (' }]),
    ).rejects.toThrow();
    const [row] = await db.select<{ user_version: number }>('PRAGMA user_version');
    expect(row?.user_version).toBe(LATEST);
    expect(await db.select("SELECT name FROM sqlite_master WHERE name = 'ok_table'")).toEqual([]);
  });

  it('enforces the one-active-job-per-target index', async () => {
    const db = createNodeDb();
    await migrate(db);
    const insert =
      "INSERT OR IGNORE INTO ai_jobs (id, kind, target_id, status, run_after, created_at, updated_at) VALUES (?, 'classify', 'n1', 'queued', 0, 0, 0)";
    await db.execute(insert, ['j1']);
    await db.execute(insert, ['j2']);
    expect(await db.select('SELECT id FROM ai_jobs')).toEqual([{ id: 'j1' }]);
  });
});
