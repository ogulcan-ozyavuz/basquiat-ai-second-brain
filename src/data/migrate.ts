// Forward-only migrator (PRODUCT.md §11.4). Same SQL files for every driver.
import type { Db } from './db';
import init001 from './migrations/001_init.sql?raw';
import briefStaleness002 from './migrations/002_brief_staleness.sql?raw';
import wispr003 from './migrations/003_wispr.sql?raw';

export interface Migration {
  version: number;
  sql: string;
}

export const MIGRATIONS: Migration[] = [
  { version: 1, sql: init001 },
  { version: 2, sql: briefStaleness002 },
  { version: 3, sql: wispr003 },
];

/** Runs every migration newer than `PRAGMA user_version`, each in its own transaction. Returns the final version. */
export async function migrate(db: Db, migrations: Migration[] = MIGRATIONS): Promise<number> {
  const [row] = await db.select<{ user_version: number }>('PRAGMA user_version');
  let current = row?.user_version ?? 0;
  for (const m of [...migrations].sort((a, b) => a.version - b.version)) {
    if (m.version <= current) continue;
    await db.batch([{ sql: m.sql }, { sql: `PRAGMA user_version = ${m.version}` }]);
    current = m.version;
  }
  return current;
}
