import type { NoteVersion, Note, DbChange } from '../types';
import type { Statement } from '../db';
import { commitWrite, createNotesRepo, domainRow, snapshotStatements, rethrowNoteConflict } from './notes';
import type { VersionsRepo, RepoContext } from './types';

export function createVersionsRepo(ctx: RepoContext): VersionsRepo {
  return {
    async list(noteId) {
      return (
        await ctx.db.select('SELECT * FROM note_versions WHERE note_id=? ORDER BY created_at DESC,rowid DESC', [noteId])
      ).map((r) => domainRow<NoteVersion>(r));
    },
    async snapshot(noteId, reason) {
      const [r] = await ctx.db.select('SELECT * FROM notes WHERE id=?', [noteId]);
      if (!r) throw new Error('Note not found');
      const statements = snapshotStatements(domainRow<Note>(r), reason, ctx.now());
      await commitWrite(ctx, statements, ['note_versions'], [noteId]);
      const [version] = await ctx.db.select('SELECT * FROM note_versions WHERE id=?', [statements[0]!.params![0]!]);
      return domainRow<NoteVersion>(version!);
    },
    async restore(versionId, opts) {
      const [row] = await ctx.db.select('SELECT * FROM note_versions WHERE id=?', [versionId]);
      if (!row) throw new Error('Version not found');
      const version = domainRow<NoteVersion>(row);
      const [current] = await ctx.db.select('SELECT * FROM notes WHERE id=?', [version.noteId]);
      if (!current) throw new Error('Note not found');

      // A failed update guard rolls back the snapshot too. Nothing emits until
      // the combined batch (snapshot, CAS check, content and derived rows) commits.
      const statements: Statement[] = snapshotStatements(domainRow<Note>(current), 'before_restore', ctx.now());
      const changes: DbChange[] = [];
      const collecting: RepoContext = {
        ...ctx,
        db: {
          select: ctx.db.select.bind(ctx.db),
          execute: ctx.db.execute.bind(ctx.db),
          batch: async (batch) => {
            statements.push(...batch);
          },
        },
        emit: (change) => changes.push(change),
      };
      await createNotesRepo(collecting).update(version.noteId, { title: version.title, bodyMd: version.bodyMd }, opts);
      try {
        await commitWrite(
          ctx,
          statements,
          [...new Set(changes.flatMap((c) => c.tables)), 'note_versions'],
          [version.noteId],
        );
      } catch (error) {
        rethrowNoteConflict(error, version.noteId);
      }
      return (await createNotesRepo(ctx).get(version.noteId))!;
    },
  };
}
