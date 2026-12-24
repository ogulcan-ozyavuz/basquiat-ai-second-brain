import { expect, test } from 'vitest';
import { makeRepos } from '../data/repos/testkit';
import { seedDemoData } from './seed';
test('seed_is_deterministic_and_sized', async () => {
  const a = await makeRepos();
  const b = await makeRepos();
  try {
    await seedDemoData(a.db, { now: 1_800_000_000_000, scale: 20 });
    await seedDemoData(b.db, { now: 1_800_000_000_000, scale: 20 });
    expect(await a.db.select('SELECT title,body_md,created_at FROM notes ORDER BY title')).toEqual(
      await b.db.select('SELECT title,body_md,created_at FROM notes ORDER BY title'),
    );
    expect(await a.db.select('SELECT id FROM notes')).toHaveLength(320);
    expect(await a.db.select('SELECT id FROM tasks')).toHaveLength(40);
    expect(await a.repos.categories.list()).toHaveLength(5);
    expect((await a.repos.people.list({ teamOnly: true })).map((p) => p.handle).sort()).toEqual([
      'ayse',
      'deniz',
      'elif',
      'mert',
    ]);
    expect(await a.repos.search.notes('"Nuvio pricing sync"')).not.toHaveLength(0);
    await seedDemoData(a.db);
    expect(await a.db.select('SELECT id FROM notes')).toHaveLength(320);
  } finally {
    a.close();
    b.close();
  }
});
test('ten_thousand_notes_under_50ms', async () => {
  const f = await makeRepos();
  try {
    await seedDemoData(f.db, { scale: 9700 });
    let dbTime = 0;
    const select = f.db.select.bind(f.db);
    f.db.select = async (sql, params) => {
      const start = performance.now();
      try {
        return await select(sql, params);
      } finally {
        dbTime += performance.now() - start;
      }
    };
    expect(await f.repos.search.notes('synthetic', { limit: 20 })).toHaveLength(20);
    expect(dbTime).toBeLessThan(50);
  } finally {
    f.close();
  }
});
