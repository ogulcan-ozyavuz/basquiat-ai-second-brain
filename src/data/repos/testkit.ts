import { createNodeDb } from '../drivers/node';
import { migrate } from '../migrate';
import type { DbChange } from '../types';
import { createRepos } from './index';
import type { Db } from '../db';
import type { Repos } from './types';

export interface RepoFixture {
  db: Db;
  repos: Repos;
  emitted: DbChange[];
  close(): void;
}

/** Isolated real SQLite fixture shared by repository tests. */
export async function makeRepos(opts: { now?: () => number } = {}): Promise<RepoFixture> {
  const db = createNodeDb();
  try {
    await migrate(db);
    const emitted: DbChange[] = [];
    const repos = createRepos({ db, now: opts.now ?? Date.now, emit: (change) => emitted.push(change) });
    return { db, repos, emitted, close: () => db.close() };
  } catch (error) {
    db.close();
    throw error;
  }
}
