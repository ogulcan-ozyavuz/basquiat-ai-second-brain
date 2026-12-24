import { expect, test } from 'vitest';
import { MIGRATIONS } from '../migrate';
import { createWebDb } from './web';
test('web_driver_migrates_scripts_binds_values_and_rolls_back', async () => {
  const db = await createWebDb({ seed: false });
  expect(await db.select('PRAGMA user_version')).toEqual([{ user_version: MIGRATIONS.at(-1)!.version }]);
  await db.execute("CREATE TABLE example (id INTEGER PRIMARY KEY, value TEXT); INSERT INTO example VALUES (1,'one');");
  await db.execute('INSERT INTO example VALUES (?,?)', [2, 'two']);
  expect(await db.select('UPDATE example SET value=? WHERE id=? RETURNING value', ['changed', 2])).toEqual([
    { value: 'changed' },
  ]);
  await expect(
    db.batch([
      { sql: 'INSERT INTO example VALUES (?,?)', params: [3, 'three'] },
      { sql: 'INSERT INTO example VALUES (?,?)', params: [1, 'duplicate'] },
    ]),
  ).rejects.toThrow();
  expect(await db.select('SELECT id FROM example ORDER BY id')).toEqual([{ id: 1 }, { id: 2 }]);
});
