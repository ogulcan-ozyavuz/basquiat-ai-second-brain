// Wispr Flow dictations (PRODUCT F16): a note per dictation plus a ledger row that keeps it from coming back.
import type { Note } from '../types';
import { commitWrite, domainRow, noteInsert } from './notes';
import type { DictationsRepo, RepoContext } from './types';

const ID_CHUNK = 500;

export function createDictationsRepo(ctx: RepoContext): DictationsRepo {
  return {
    async import(entry) {
      const insert = await noteInsert(ctx, {
        bodyMd: entry.bodyMd,
        source: 'import',
        sourceDetail: 'wispr',
        createdAt: entry.dictatedAt,
        enqueueClassify: true,
      });
      insert.statements.push({
        sql: 'INSERT INTO wispr_imports (entry_id,note_id,app,app_name,dictated_at,imported_at) VALUES (?,?,?,?,?,?)',
        params: [entry.entryId, insert.id, entry.app, entry.appName, entry.dictatedAt, ctx.now()],
      });
      await commitWrite(ctx, insert.statements, [...insert.tables, 'wispr_imports'], [insert.id]);
      const [row] = await ctx.db.select('SELECT * FROM notes WHERE id=?', [insert.id]);
      return domainRow<Note>(row!);
    },
    async importedIds(entryIds) {
      const found = new Set<string>();
      for (let start = 0; start < entryIds.length; start += ID_CHUNK) {
        const chunk = entryIds.slice(start, start + ID_CHUNK);
        const rows = await ctx.db.select<{ entry_id: string }>(
          `SELECT entry_id FROM wispr_imports WHERE entry_id IN (${chunk.map(() => '?').join(',')})`,
          chunk,
        );
        for (const row of rows) found.add(row.entry_id);
      }
      return found;
    },
    async newestDictatedAt() {
      const [row] = await ctx.db.select<{ at: number | null }>('SELECT max(dictated_at) at FROM wispr_imports');
      return row?.at ?? null;
    },
    async sourceFor(noteId) {
      const [row] = await ctx.db.select<{ app: string | null; app_name: string | null }>(
        'SELECT app, app_name FROM wispr_imports WHERE note_id=?',
        [noteId],
      );
      return row ? { app: row.app, appName: row.app_name } : null;
    },
  };
}
