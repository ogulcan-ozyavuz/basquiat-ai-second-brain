import { newId } from '../../lib/ids';
import type { Statement } from '../db';
import type { LinkedNoteRef, LinkCandidate, NoteLink } from '../types';
import { commitWrite, domainRow, createNotesRepo } from './notes';
import { normalizeForSearch } from '../../lib/normalize';
import type { LinksRepo, RepoContext } from './types';

export function createLinksRepo(ctx: RepoContext): LinksRepo {
  return {
    async forNote(noteId) {
      const note = await createNotesRepo(ctx).get(noteId);
      if (!note) return { backlinks: [], aiRelated: [], sameProject: [] };
      const fields =
        'l.id linkId,n.id noteId,n.title,n.category_id categoryId,n.created_at createdAt,l.reason,l.strength';
      const backlinks = await ctx.db.select<LinkedNoteRef>(
        `SELECT ${fields} FROM note_links l JOIN notes n ON n.id=l.src_id WHERE l.dst_id=? AND l.kind='wikilink' AND l.status='active' AND n.deleted_at IS NULL ORDER BY n.created_at DESC`,
        [noteId],
      );
      const aiRelated = await ctx.db.select<LinkedNoteRef>(
        `SELECT ${fields} FROM note_links l JOIN notes n ON n.id=CASE WHEN l.src_id=? THEN l.dst_id ELSE l.src_id END WHERE (l.src_id=? OR l.dst_id=?) AND l.kind='ai' AND l.status='active' AND n.deleted_at IS NULL ORDER BY l.strength DESC`,
        [noteId, noteId, noteId],
      );
      const sameProject = note.projectId
        ? await ctx.db.select<LinkedNoteRef>(
            'SELECT NULL linkId,id noteId,title,category_id categoryId,created_at createdAt,NULL reason,NULL strength FROM notes WHERE project_id=? AND id<>? AND deleted_at IS NULL ORDER BY created_at DESC LIMIT 10',
            [note.projectId, noteId],
          )
        : [];
      const seen = new Set<string>();
      return {
        backlinks,
        aiRelated: aiRelated.filter((link) => {
          if (seen.has(link.noteId)) return false;
          seen.add(link.noteId);
          return true;
        }),
        sameProject,
      };
    },
    async wikilinkTargets(noteId) {
      const rows = await ctx.db.select<{ title: string; noteId: string | null; categoryId: string | null }>(
        `SELECT l.dst_title title,target.id noteId,target.category_id categoryId
         FROM note_links l
         JOIN notes source ON source.id=l.src_id AND source.deleted_at IS NULL
         LEFT JOIN notes target ON target.id=l.dst_id AND target.deleted_at IS NULL
         WHERE l.src_id=? AND l.kind='wikilink' AND l.status='active' AND l.dst_title IS NOT NULL
         ORDER BY l.rowid`,
        [noteId],
      );
      const seen = new Set<string>();
      return rows.filter((row) => {
        const title = normalizeForSearch(row.title);
        if (seen.has(title)) return false;
        seen.add(title);
        return true;
      });
    },
    async candidatesForAi(noteId, limit = 30) {
      const note = await createNotesRepo(ctx).get(noteId);
      if (!note || note.aiExcluded) return [];
      const terms = [
        ...new Set(
          normalizeForSearch(
            [note.title, ...note.topics.map((t) => t.name), ...note.aiKeyPoints, note.bodyMd.slice(0, 500)].join(' '),
          ).match(/[\p{L}\p{N}]{3,}/gu) ?? [],
        ),
      ].slice(0, 24);
      const [schema] = await ctx.db.select<{ sql: string }>("SELECT sql FROM sqlite_master WHERE name='notes_fts'");
      const fts = schema?.sql.includes('VIRTUAL TABLE');
      const predicate = fts
        ? 'notes_fts MATCH ?'
        : terms.map(() => "(notes_fts.title || ' ' || notes_fts.topics || ' ' || notes_fts.body) LIKE ?").join(' OR ');
      const searchParams = fts ? [terms.map((t) => `"${t}"*`).join(' OR ')] : terms.map((t) => `%${t}%`);
      const hits = terms.length
        ? await ctx.db.select<{ noteId: string }>(
            `SELECT n.id noteId FROM notes_fts JOIN notes n ON n.id=notes_fts.note_id WHERE (${predicate}) AND n.deleted_at IS NULL AND n.ai_excluded=0 AND n.id<>? ORDER BY ${fts ? 'bm25(notes_fts,0,10,1,4,3),' : ''}n.created_at DESC LIMIT 20`,
            [...searchParams, noteId],
          )
        : [];
      const project = note.projectId
        ? await ctx.db.select<{ id: string }>(
            'SELECT id FROM notes WHERE project_id=? AND deleted_at IS NULL AND ai_excluded=0 AND id<>? ORDER BY created_at DESC LIMIT 30',
            [note.projectId, noteId],
          )
        : [];
      const shared = await ctx.db.select<{ id: string }>(
        'SELECT nt.note_id id FROM note_topics nt JOIN notes n ON n.id=nt.note_id WHERE nt.topic_id IN (SELECT topic_id FROM note_topics WHERE note_id=?) AND n.deleted_at IS NULL AND n.ai_excluded=0 GROUP BY nt.note_id HAVING count(*)>=2 ORDER BY n.created_at DESC',
        [noteId],
      );
      const rejected = await ctx.db.select<{ id: string }>(
        "SELECT CASE WHEN src_id=? THEN dst_id ELSE src_id END id FROM note_links WHERE (src_id=? OR dst_id=?) AND status='rejected'",
        [noteId, noteId, noteId],
      );
      const exclude = new Set([noteId, ...rejected.map((r) => r.id)]);
      const ids = [...new Set([...hits.map((h) => h.noteId), ...project.map((p) => p.id), ...shared.map((n) => n.id)])]
        .filter((id) => !exclude.has(id))
        .slice(0, Math.min(30, Math.max(0, limit)));
      const result: LinkCandidate[] = [];
      for (const id of ids) {
        const [row] = await ctx.db.select<LinkCandidate>(
          'SELECT id,title,created_at createdAt,coalesce(ai_summary,substr(body_md,1,300)) summary FROM notes WHERE id=? AND ai_excluded=0 AND deleted_at IS NULL',
          [id],
        );
        if (row) result.push(row);
      }
      return result;
    },
    async replaceAi(noteId, related) {
      const note = await createNotesRepo(ctx).get(noteId);
      if (!note || note.aiExcluded) return;
      const sourceEligible = 'EXISTS (SELECT 1 FROM notes WHERE id=? AND deleted_at IS NULL AND ai_excluded=0)';
      const statements: Statement[] = [
        {
          sql: `DELETE FROM note_links
              WHERE src_id=? AND kind='ai' AND status='active' AND ${sourceEligible}`,
          params: [noteId, noteId],
        },
      ];
      const seen = new Set<string>();
      for (const link of related) {
        if (
          link.noteId === noteId ||
          seen.has(link.noteId) ||
          !Number.isFinite(link.strength) ||
          link.strength < 0.5 ||
          link.strength > 1
        )
          continue;
        seen.add(link.noteId);
        statements.push({
          sql: `INSERT OR IGNORE INTO note_links (id,src_id,dst_id,kind,reason,strength,created_at)
                SELECT ?,?,?,'ai',?,?,?
                WHERE ${sourceEligible}
                  AND EXISTS (SELECT 1 FROM notes WHERE id=? AND deleted_at IS NULL AND ai_excluded=0)
                  AND NOT EXISTS (
                    SELECT 1 FROM note_links
                    WHERE ((src_id=? AND dst_id=?) OR (src_id=? AND dst_id=?)) AND status='rejected'
                  )`,
          params: [
            newId(),
            noteId,
            link.noteId,
            link.reason,
            link.strength,
            ctx.now(),
            noteId,
            link.noteId,
            noteId,
            link.noteId,
            link.noteId,
            noteId,
          ],
        });
        if (seen.size >= 5) break;
      }
      await commitWrite(ctx, statements, ['note_links'], [noteId]);
    },
    async addManual(srcId, dstId, reason) {
      const id = newId();
      await commitWrite(
        ctx,
        [
          {
            sql: "INSERT INTO note_links (id,src_id,dst_id,kind,reason,created_at) VALUES (?,?,?,'manual',?,?)",
            params: [id, srcId, dstId, reason, ctx.now()],
          },
        ],
        ['note_links'],
        [id],
      );
      const [row] = await ctx.db.select('SELECT * FROM note_links WHERE id=?', [id]);
      return domainRow<NoteLink>(row!);
    },
    async reject(linkId) {
      await commitWrite(
        ctx,
        [
          {
            sql: "UPDATE note_links SET status='rejected' WHERE kind='ai' AND EXISTS (SELECT 1 FROM note_links selected WHERE selected.id=? AND selected.kind='ai' AND ((selected.src_id=note_links.src_id AND selected.dst_id=note_links.dst_id) OR (selected.src_id=note_links.dst_id AND selected.dst_id=note_links.src_id)))",
            params: [linkId],
          },
        ],
        ['note_links'],
        [linkId],
      );
    },
    async remove(linkId) {
      await commitWrite(
        ctx,
        [{ sql: 'DELETE FROM note_links WHERE id=?', params: [linkId] }],
        ['note_links'],
        [linkId],
      );
    },
  };
}
