import type { SettingsRepo, RepoContext } from './types';

export function createSettingsRepo(ctx: RepoContext): SettingsRepo {
  return {
    async get<T>(key: string, fallback: T) {
      const [row] = await ctx.db.select<{ value: string }>('SELECT value FROM settings WHERE key = ?', [key]);
      return row ? (JSON.parse(row.value) as T) : fallback;
    },
    async set(key, value) {
      const json = JSON.stringify(value);
      if (json === undefined) throw new TypeError('Setting must be JSON serializable');
      await ctx.db.execute(
        'INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
        [key, json],
      );
      ctx.emit({ tables: ['settings'], ids: [key] });
    },
    async delete(key) {
      await ctx.db.execute('DELETE FROM settings WHERE key = ?', [key]);
      ctx.emit({ tables: ['settings'], ids: [key] });
    },
  };
}
