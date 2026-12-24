import { newId } from '../../lib/ids';
import { noteContentHash } from '../../lib/hash';
import { normalizeForSearch } from '../../lib/normalize';
import type { Db, SqlValue, Statement } from '../db';
import {
  extractHashtags,
  extractMentions,
  extractWikilinks,
  isLinkableTitle,
  plainSnippet,
  rewriteWikilinks,
  stripImageSyntax,
} from '../extract';
import {
  PALETTE,
  type Note,
  type NoteDetail,
  type NoteFilter,
  type NoteListItem,
  type PaletteKey,
  type TableName,
} from '../types';
import { enqueueJobStatement } from './shared';
import { NoteConflictError, type CreateNoteInput, type NotesRepo, type RepoContext } from './types';

/** Maps SQLite's persisted representation to the domain's camelCase fields. */
export function domainRow<T>(raw: Record<string, unknown>): T {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(raw)) {
    const camel = key.replace(/_([a-z])/g, (_, c: string) => c.toUpperCase());
    out[camel] = ['pinned', 'ai_excluded', 'is_team_member'].includes(key)
      ? Boolean(value)
      : ['aliases', 'ai_key_points'].includes(key)
        ? JSON.parse(String(value ?? '[]'))
        : value;
  }
  return out as T;
}

export async function leastUsedColor(db: Db, table: 'categories' | 'projects' | 'people'): Promise<PaletteKey> {
  const rows = await db.select<{ color: string; n: number }>(`SELECT color, count(*) n FROM ${table} GROUP BY color`);
  const counts = new Map(rows.map((r) => [r.color, r.n]));
  return PALETTE.reduce((best, color) => ((counts.get(color) ?? 0) < (counts.get(best) ?? 0) ? color : best));
}

export async function commitWrite(
  ctx: RepoContext,
  statements: Statement[],
  tables: TableName[],
  ids?: string[],
): Promise<void> {
  await ctx.db.batch(statements);
  ctx.emit({ tables: [...new Set(tables)], ...(ids ? { ids } : {}) });
}

/** A failed CHECK rolls back the entire batch, including snapshots and derived rows. */
export function noteContentGuard(id: string, expectedContentHash: string): Statement[] {
  const token = newId();
  return [
    {
      sql: `CREATE TEMP TABLE IF NOT EXISTS note_content_guard (
      token TEXT PRIMARY KEY,
      matches INTEGER NOT NULL CONSTRAINT basquiat_note_current CHECK(matches = 1)
    )`,
    },
    {
      sql: `INSERT INTO temp.note_content_guard (token, matches)
      SELECT ?, EXISTS(SELECT 1 FROM notes WHERE id=? AND content_hash=?)`,
      params: [token, id, expectedContentHash],
    },
    { sql: 'DELETE FROM temp.note_content_guard WHERE token=?', params: [token] },
  ];
}

export function rethrowNoteConflict(error: unknown, id: string): never {
  if (error instanceof Error && error.message.includes('basquiat_note_current')) {
    throw new NoteConflictError(id);
  }
  throw error;
}

export function snapshotStatements(note: Note, reason: string, now: number): Statement[] {
  return [
    {
      sql: 'INSERT INTO note_versions (id,note_id,title,body_md,reason,created_at) VALUES (?,?,?,?,?,?)',
      params: [newId(), note.id, note.title, note.bodyMd, reason, now],
    },
    {
      sql: 'DELETE FROM note_versions WHERE note_id = ? AND id NOT IN (SELECT id FROM note_versions WHERE note_id = ? ORDER BY created_at DESC,rowid DESC LIMIT 50)',
      params: [note.id, note.id],
    },
  ];
}

export function ftsStatements(
  id: string,
  title: string,
  body: string,
  topics: string[],
  people: string[],
): Statement[] {
  return [
    { sql: 'DELETE FROM notes_fts WHERE note_id = ?', params: [id] },
    {
      sql: 'INSERT INTO notes_fts (note_id,title,body,topics,people) VALUES (?,?,?,?,?)',
      params: [id, ...[title, stripImageSyntax(body), topics.join(' '), people.join(' ')].map(normalizeForSearch)],
    },
  ];
}

// SQLite has no portable Unicode normalization function. Planning computes the
// normalized dictionary; the in-transaction identity snapshot makes it safe to
// join that dictionary against the relationships that actually committed.
const ENTITY_SNAPSHOT_SQL = `SELECT json_array(
  (SELECT json_group_array(json_array(id,name,description,color,position,archived_at))
   FROM (SELECT * FROM categories ORDER BY id)),
  (SELECT json_group_array(json_array(id,name,aliases,color,status))
   FROM (SELECT * FROM projects ORDER BY id)),
  (SELECT json_group_array(json_array(id,name,handle,color,is_team_member,archived_at))
   FROM (SELECT * FROM people ORDER BY id)),
  (SELECT json_group_array(json_array(id,name)) FROM (SELECT * FROM topics ORDER BY id))
) value`;

export async function entitySnapshot(db: Db): Promise<string> {
  const [row] = await db.select<{ value: string }>(ENTITY_SNAPSHOT_SQL);
  return row!.value;
}

export function entityGuard(snapshot: string, token: string): Statement[] {
  return [
    {
      sql: `CREATE TEMP TABLE IF NOT EXISTS data_plan_guard (
      token TEXT PRIMARY KEY,
      stable INTEGER NOT NULL CONSTRAINT basquiat_plan_current CHECK (stable=1)
    )`,
    },
    {
      sql: `INSERT INTO temp.data_plan_guard (token,stable) SELECT ?, (${ENTITY_SNAPSHOT_SQL})=?`,
      params: [token, snapshot],
    },
  ];
}

export function isPlanningConflict(error: unknown): boolean {
  return error instanceof Error && error.message.includes('basquiat_plan_current');
}

export interface IndexNormalization {
  topics: Record<string, string>;
  people: Record<string, string>;
}

export async function indexNormalization(db: Db): Promise<IndexNormalization> {
  const topics = await db.select<{ name: string }>('SELECT name FROM topics');
  const people = await db.select<{ name: string; handle: string }>('SELECT name,handle FROM people');
  return {
    topics: Object.fromEntries(topics.map((t) => [t.name, normalizeForSearch(t.name)])),
    people: Object.fromEntries(
      people.map((p) => [`${p.name}\n${p.handle}`, normalizeForSearch(`${p.name} ${p.handle}`)]),
    ),
  };
}

export function relationshipIndexStatement(
  scope: { noteId: string } | { personId: string },
  normalized: IndexNormalization,
): Statement {
  const where = 'noteId' in scope ? 'note_id=?' : 'note_id IN (SELECT note_id FROM note_people WHERE person_id=?)';
  return {
    sql: `UPDATE notes_fts SET
      topics=coalesce((
        SELECT group_concat(dictionary.value,' ')
        FROM note_topics nt JOIN topics t ON t.id=nt.topic_id
        JOIN json_each(?) dictionary ON dictionary.key=t.name
        WHERE nt.note_id=notes_fts.note_id
      ),''),
      people=coalesce((
        SELECT group_concat(dictionary.value,' ')
        FROM note_people np JOIN people p ON p.id=np.person_id
        JOIN json_each(?) dictionary ON dictionary.key=p.name || char(10) || p.handle
        WHERE np.note_id=notes_fts.note_id
      ),'')
      WHERE ${where}`,
    params: [
      JSON.stringify(normalized.topics),
      JSON.stringify(normalized.people),
      'noteId' in scope ? scope.noteId : scope.personId,
    ],
  };
}

/** Title-only AI plan. Every dependent write requires the guarded title to have landed. */
export async function aiTitleStatements(ctx: RepoContext, note: Note, title: string): Promise<Statement[]> {
  const hash = await noteContentHash(title, note.bodyMd);
  const now = ctx.now();
  const applied = `EXISTS (
    SELECT 1 FROM notes
    WHERE id=? AND content_hash=? AND title=? AND title_source='ai'
      AND ai_excluded=0 AND deleted_at IS NULL
  )`;
  const appliedParams: SqlValue[] = [note.id, hash, title];
  const statements: Statement[] = [
    {
      sql: `UPDATE notes SET title=?,title_source='ai',content_hash=?,updated_at=?
          WHERE id=? AND content_hash=? AND body_md=?
            AND (title_source='ai' OR title='')
            AND ai_excluded=0 AND deleted_at IS NULL`,
      params: [title, hash, now, note.id, note.contentHash, note.bodyMd],
    },
    {
      sql: `UPDATE notes_fts SET title=? WHERE note_id=? AND ${applied}`,
      params: [normalizeForSearch(title), note.id, ...appliedParams],
    },
  ];
  // Same rule as a user rename: never write a title that can't round-trip through [[…]] into backlinks.
  const incoming = isLinkableTitle(title)
    ? await ctx.db.select(
        `SELECT DISTINCT n.* FROM notes n JOIN note_links l ON l.src_id=n.id
         WHERE l.dst_id=? AND l.kind='wikilink' AND n.id<>? AND n.deleted_at IS NULL`,
        [note.id, note.id],
      )
    : [];
  for (const row of incoming) {
    const linked = domainRow<Note>(row);
    const links = await ctx.db.select<{ dst_title: string }>(
      "SELECT dst_title FROM note_links WHERE src_id=? AND dst_id=? AND kind='wikilink'",
      [linked.id, note.id],
    );
    const body = rewriteWikilinks(
      linked.bodyMd,
      links.map((link) => link.dst_title),
      title,
    );
    const linkedHash = await noteContentHash(linked.title, body);
    const linkedApplied = `EXISTS (SELECT 1 FROM notes WHERE id=? AND content_hash=? AND deleted_at IS NULL)`;
    statements.push(
      {
        sql: `UPDATE notes SET body_md=?,content_hash=?,updated_at=?
            WHERE id=? AND content_hash=? AND deleted_at IS NULL AND ${applied}
              AND EXISTS (SELECT 1 FROM note_links WHERE src_id=? AND dst_id=? AND kind='wikilink')`,
        params: [body, linkedHash, now, linked.id, linked.contentHash, ...appliedParams, linked.id, note.id],
      },
      {
        sql: `UPDATE note_links SET dst_title=?
            WHERE src_id=? AND dst_id=? AND kind='wikilink' AND ${linkedApplied} AND ${applied}`,
        params: [title, linked.id, note.id, linked.id, linkedHash, ...appliedParams],
      },
      {
        sql: `UPDATE notes_fts SET body=? WHERE note_id=? AND ${linkedApplied} AND ${applied}`,
        params: [normalizeForSearch(body), linked.id, linked.id, linkedHash, ...appliedParams],
      },
    );
  }
  const dangling = await ctx.db.select<{ id: string; src_id: string; dst_title: string }>(
    "SELECT id,src_id,dst_title FROM note_links WHERE kind='wikilink' AND dst_id IS NULL",
  );
  for (const link of dangling) {
    if (normalizeForSearch(link.dst_title) !== normalizeForSearch(title)) continue;
    statements.push(
      {
        sql: `UPDATE OR IGNORE note_links SET dst_id=? WHERE id=? AND dst_id IS NULL AND ${applied}`,
        params: [note.id, link.id, ...appliedParams],
      },
      {
        sql: `DELETE FROM note_links WHERE id=? AND dst_id IS NULL AND ${applied}
            AND EXISTS (SELECT 1 FROM note_links WHERE src_id=? AND dst_id=? AND kind='wikilink')`,
        params: [link.id, ...appliedParams, link.src_id, note.id],
      },
    );
  }
  return statements;
}

/** Builds all derived Markdown writes before the caller commits its single transaction. */
export async function markdownStatements(
  ctx: RepoContext,
  id: string,
  title: string,
  body: string,
  pins?: Array<{ title: string; noteId: string | null }>,
): Promise<Statement[]> {
  const statements: Statement[] = [
    { sql: "DELETE FROM note_people WHERE note_id = ? AND source = 'mention'", params: [id] },
    { sql: "DELETE FROM note_topics WHERE note_id = ? AND source = 'user'", params: [id] },
    { sql: "DELETE FROM note_links WHERE src_id = ? AND kind = 'wikilink'", params: [id] },
  ];
  const people = await ctx.db.select<{ id: string; name: string; handle: string }>(
    'SELECT id,name,handle FROM people WHERE archived_at IS NULL',
  );
  const mentions = new Set(extractMentions(body).map(normalizeForSearch));
  const mentioned = people.filter((p) => mentions.has(normalizeForSearch(p.handle)));
  for (const p of mentioned)
    statements.push({
      sql: "INSERT INTO note_people (note_id,person_id,source) VALUES (?,?,'mention') ON CONFLICT(note_id,person_id) DO UPDATE SET source = 'mention'",
      params: [id, p.id],
    });
  const knownTopics = await ctx.db.select<{ name: string }>('SELECT name FROM topics');
  const canonicalTopics = new Map(knownTopics.map((t) => [normalizeForSearch(t.name), t.name]));
  const tags = extractHashtags(body).map((tag) => {
    const key = normalizeForSearch(tag);
    const name = canonicalTopics.get(key) ?? tag;
    canonicalTopics.set(key, name);
    return name;
  });
  for (const name of new Set(tags)) {
    statements.push({ sql: 'INSERT OR IGNORE INTO topics (id,name) VALUES (?,?)', params: [newId(), name] });
    statements.push({
      sql: "INSERT INTO note_topics (note_id,topic_id,source) SELECT ?,id,'user' FROM topics WHERE name = ? COLLATE NOCASE ON CONFLICT(note_id,topic_id) DO UPDATE SET source = 'user'",
      params: [id, name],
    });
  }
  const previous = await ctx.db.select<{ dst_title: string; dst_id: string | null }>(
    "SELECT dst_title,dst_id FROM note_links WHERE src_id = ? AND kind = 'wikilink' ORDER BY rowid",
    [id],
  );
  const seenTitles = new Set<string>();
  const seenIds = new Set<string>();
  for (const text of extractWikilinks(body)) {
    const key = normalizeForSearch(text);
    if (seenTitles.has(key)) continue;
    seenTitles.add(key);
    // v1 pins one target per title; the first explicit non-null pin wins.
    const pin = pins?.find((p) => normalizeForSearch(p.title) === key && p.noteId !== null);
    const prior = pins === undefined ? previous.find((p) => normalizeForSearch(p.dst_title) === key) : undefined;
    let dst = pin?.noteId ?? prior?.dst_id ?? null;
    if (dst && !(await ctx.db.select('SELECT id FROM notes WHERE id = ? AND deleted_at IS NULL', [dst])).length)
      dst = null;
    if (!dst) {
      const matches = await ctx.db.select<{ id: string; title: string }>(
        'SELECT id,title FROM notes WHERE deleted_at IS NULL ORDER BY updated_at DESC,rowid DESC',
      );
      dst = matches.find((n) => normalizeForSearch(n.title) === key)?.id ?? null;
    }
    if (dst && seenIds.has(dst)) continue;
    if (dst) seenIds.add(dst);
    statements.push({
      sql: "INSERT INTO note_links (id,src_id,dst_id,dst_title,kind,created_at) VALUES (?,?,?,?,'wikilink',?)",
      params: [newId(), id, dst, text, ctx.now()],
    });
  }
  const aiTopics = await ctx.db.select<{ name: string }>(
    "SELECT t.name FROM topics t JOIN note_topics nt ON nt.topic_id=t.id WHERE nt.note_id=? AND nt.source='ai'",
    [id],
  );
  const aiPeople = await ctx.db.select<{ name: string; handle: string }>(
    "SELECT p.name,p.handle FROM people p JOIN note_people np ON np.person_id=p.id WHERE np.note_id=? AND np.source='ai'",
    [id],
  );
  statements.push(
    ...ftsStatements(
      id,
      title,
      body,
      [...tags, ...aiTopics.map((t) => t.name)],
      [...mentioned, ...aiPeople].map((p) => `${p.name} ${p.handle}`),
    ),
  );
  const dangling = await ctx.db.select<{ id: string; src_id: string; dst_title: string }>(
    "SELECT id,src_id,dst_title FROM note_links WHERE dst_id IS NULL AND kind='wikilink'",
  );
  for (const link of dangling.filter(
    (l) => normalizeForSearch(l.dst_title) === normalizeForSearch(title) && l.src_id !== id,
  )) {
    statements.push({ sql: 'UPDATE OR IGNORE note_links SET dst_id=? WHERE id=?', params: [id, link.id] });
    statements.push({
      sql: "DELETE FROM note_links WHERE id=? AND dst_id IS NULL AND EXISTS (SELECT 1 FROM note_links WHERE src_id=? AND dst_id=? AND kind='wikilink')",
      params: [link.id, link.src_id, id],
    });
  }
  return statements;
}

export function noteWhere(filter: NoteFilter, trash = false): { sql: string; params: SqlValue[] } {
  const parts = [trash ? 'n.deleted_at IS NOT NULL' : 'n.deleted_at IS NULL'];
  const params: SqlValue[] = [];
  for (const [key, column] of [
    ['categoryId', 'category_id'],
    ['projectId', 'project_id'],
    ['source', 'source'],
  ] as const) {
    if (filter[key] !== undefined) {
      parts.push(`n.${column} IS ?`);
      params.push(filter[key]!);
    }
  }
  if (filter.sourceDetail !== undefined) {
    parts.push('n.source_detail = ?');
    params.push(filter.sourceDetail);
  }
  if (filter.personId) {
    parts.push('EXISTS (SELECT 1 FROM note_people np WHERE np.note_id=n.id AND np.person_id=?)');
    params.push(filter.personId);
  }
  if (filter.from !== undefined) {
    parts.push('n.created_at >= ?');
    params.push(filter.from);
  }
  if (filter.to !== undefined) {
    parts.push('n.created_at <= ?');
    params.push(filter.to);
  }
  return { sql: parts.join(' AND '), params };
}

const NOTE_TABLES: TableName[] = ['notes', 'note_people', 'note_topics', 'topics', 'note_links'];

/** The statements that create a note (row, derived rows, classify job). Other repos add theirs to the same batch. */
export async function noteInsert(
  ctx: RepoContext,
  input: CreateNoteInput,
): Promise<{ id: string; statements: Statement[]; tables: TableName[] }> {
  const id = newId();
  const now = ctx.now();
  const title = input.title ?? '';
  const [setting] = await ctx.db.select<{ value: string }>("SELECT value FROM settings WHERE key='ai.autoOrganize'");
  const queue = !input.aiExcluded && input.enqueueClassify && setting?.value !== 'false';
  const statements: Statement[] = [
    {
      sql: 'INSERT INTO notes (id,title,title_source,body_md,source,source_detail,category_id,category_source,project_id,project_source,ai_excluded,content_hash,ai_status,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
      params: [
        id,
        title,
        title ? 'user' : 'ai',
        input.bodyMd,
        input.source,
        input.sourceDetail ?? null,
        input.categoryId ?? null,
        input.categoryId ? (input.filingBy ?? 'user') : null,
        input.projectId ?? null,
        input.projectId ? (input.filingBy ?? 'user') : null,
        input.aiExcluded ?? false,
        await noteContentHash(title, input.bodyMd),
        input.aiExcluded ? 'skipped' : queue ? 'queued' : 'pending',
        input.createdAt ?? now,
        now,
      ],
    },
  ];
  statements.push(...(await markdownStatements(ctx, id, title, input.bodyMd)));
  if (queue) statements.push(enqueueJobStatement('classify', id, now, now));
  return { id, statements, tables: [...NOTE_TABLES, ...(queue ? ['ai_jobs' as const] : [])] };
}

export function createNotesRepo(ctx: RepoContext): NotesRepo {
  const tables = NOTE_TABLES;
  async function requireNote(id: string): Promise<Note> {
    const [r] = await ctx.db.select('SELECT * FROM notes WHERE id=?', [id]);
    if (!r) throw new Error('Note not found');
    return domainRow<Note>(r);
  }
  async function detail(id: string): Promise<NoteDetail | null> {
    const [row] = await ctx.db.select('SELECT * FROM notes WHERE id=? AND deleted_at IS NULL', [id]);
    if (!row) return null;
    const people = await ctx.db.select(
      'SELECT p.id,p.name,p.handle,p.color,np.source AS link_source FROM note_people np JOIN people p ON p.id=np.person_id WHERE np.note_id=? ORDER BY p.name',
      [id],
    );
    const topics = await ctx.db.select(
      'SELECT t.id,t.name,nt.source FROM note_topics nt JOIN topics t ON t.id=nt.topic_id WHERE nt.note_id=? ORDER BY t.name',
      [id],
    );
    return {
      ...domainRow<Note>(row),
      people: people.map((r) => domainRow<NoteDetail['people'][number]>(r)),
      topics: topics.map((r) => domainRow<NoteDetail['topics'][number]>(r)),
    };
  }
  async function listRows(filter: NoteFilter, limit: number, offset: number, trash = false): Promise<NoteListItem[]> {
    const where = noteWhere(filter, trash);
    const rows = await ctx.db.select(
      `SELECT n.* FROM notes n WHERE ${where.sql} ORDER BY pinned DESC, created_at ${filter.sort === 'oldest' ? 'ASC' : 'DESC'},id LIMIT ? OFFSET ?`,
      [...where.params, limit, offset],
    );
    const result: NoteListItem[] = [];
    for (const row of rows) {
      const note = domainRow<Note>(row);
      const people = await ctx.db.select<NoteListItem['people'][number]>(
        'SELECT p.id,p.name,p.handle,p.color FROM people p JOIN note_people np ON np.person_id=p.id WHERE np.note_id=? ORDER BY p.name',
        [note.id],
      );
      result.push({ ...note, snippet: plainSnippet(note.bodyMd, 200), people });
    }
    return result;
  }
  const repo: NotesRepo = {
    async create(input) {
      const insert = await noteInsert(ctx, input);
      await commitWrite(ctx, insert.statements, insert.tables, [insert.id]);
      return requireNote(insert.id);
    },
    get: detail,
    async getMany(ids, opts) {
      const notes = await Promise.all([...new Set(ids)].map(detail));
      return notes.filter((n): n is NoteDetail => n !== null && (!opts?.forAi || !n.aiExcluded));
    },
    async update(id, patch, opts) {
      const note = await requireNote(id);
      const now = ctx.now();
      const title = patch.title ?? note.title;
      const body = patch.bodyMd ?? note.bodyMd;
      const statements: Statement[] = [];
      if (opts?.expectedContentHash !== undefined) {
        statements.push(...noteContentGuard(id, opts.expectedContentHash));
      }
      if (title !== note.title || body !== note.bodyMd) {
        const [last] = await ctx.db.select<{ at: number | null }>(
          "SELECT max(created_at) at FROM note_versions WHERE note_id=? AND reason='hourly'",
          [id],
        );
        if (last?.at == null || now - last.at >= 3_600_000) statements.push(...snapshotStatements(note, 'hourly', now));
      }
      statements.push({
        sql: 'UPDATE notes SET title=?,body_md=?,title_source=?,content_hash=?,updated_at=? WHERE id=?',
        params: [
          title,
          body,
          title !== note.title ? 'user' : note.titleSource,
          await noteContentHash(title, body),
          now,
          id,
        ],
      });
      statements.push(...(await markdownStatements(ctx, id, title, body, patch.wikilinkTargets)));
      const changedIds = [id];
      // A blank title or one with `]`/newline can't be written as [[…]] and read back (extract.ts): rewriting
      // backlinks to it would corrupt every linking note. Keep them pointing at the last linkable title; the
      // next linkable rename rewrites them from there.
      if (title !== note.title && isLinkableTitle(title)) {
        const incoming = await ctx.db.select(
          "SELECT DISTINCT n.* FROM notes n JOIN note_links l ON l.src_id=n.id WHERE l.dst_id=? AND l.kind='wikilink' AND n.id<>?",
          [id, id],
        );
        for (const r of incoming) {
          const linked = domainRow<Note>(r);
          statements.unshift(...noteContentGuard(linked.id, linked.contentHash));
          const [lastLinked] = await ctx.db.select<{ at: number | null }>(
            "SELECT max(created_at) at FROM note_versions WHERE note_id=? AND reason='hourly'",
            [linked.id],
          );
          if (lastLinked?.at == null || now - lastLinked.at >= 3_600_000)
            statements.push(...snapshotStatements(linked, 'hourly', now));
          const linkRows = await ctx.db.select<{ dst_title: string }>(
            "SELECT dst_title FROM note_links WHERE src_id=? AND dst_id=? AND kind='wikilink'",
            [linked.id, id],
          );
          const rewritten = rewriteWikilinks(
            linked.bodyMd,
            linkRows.map((link) => link.dst_title),
            title,
          );
          statements.push({
            sql: 'UPDATE notes SET body_md=?,content_hash=?,updated_at=? WHERE id=?',
            params: [rewritten, await noteContentHash(linked.title, rewritten), now, linked.id],
          });
          statements.push({
            sql: "UPDATE note_links SET dst_title=? WHERE src_id=? AND dst_id=? AND kind='wikilink'",
            params: [title, linked.id, id],
          });
          statements.push({
            sql: 'UPDATE notes_fts SET body=? WHERE note_id=?',
            params: [normalizeForSearch(rewritten), linked.id],
          });
          changedIds.push(linked.id);
        }
      }
      try {
        await commitWrite(ctx, statements, [...tables, 'note_versions'], changedIds);
      } catch (error) {
        rethrowNoteConflict(error, id);
      }
      return requireNote(id);
    },
    async setFiling(id, patch, by) {
      const statements: Statement[] = [];
      for (const [key, column] of [
        ['categoryId', 'category'],
        ['projectId', 'project'],
      ] as const) {
        if (patch[key] !== undefined)
          statements.push({
            sql: `UPDATE notes SET ${column}_id=?,${column}_source=?,updated_at=? WHERE id=?${by === 'ai' ? ` AND (${column}_source IS NULL OR ${column}_source<>'user') AND ai_excluded=0` : ''}`,
            params: [patch[key]!, by, ctx.now(), id],
          });
      }
      await commitWrite(ctx, statements, ['notes'], [id]);
      return requireNote(id);
    },
    async restoreFiling(id, previous, expected) {
      const result = await ctx.db.execute(
        'UPDATE notes SET category_id=?,category_source=?,project_id=?,project_source=?,updated_at=? WHERE id=? AND category_id IS ? AND project_id IS ?',
        [
          previous.categoryId,
          previous.categorySource,
          previous.projectId,
          previous.projectSource,
          ctx.now(),
          id,
          expected.categoryId,
          expected.projectId,
        ],
      );
      if (result.changes) ctx.emit({ tables: ['notes'], ids: [id] });
      return result.changes > 0;
    },
    async setAiTitle(id, title) {
      for (let attempt = 0; attempt < 3; attempt++) {
        const note = await requireNote(id);
        if (note.aiExcluded || note.deletedAt !== null || (note.titleSource === 'user' && note.title)) return;
        const token = newId();
        const statements = await aiTitleStatements(ctx, note, title);
        await ctx.db.batch([
          { sql: `CREATE TEMP TABLE IF NOT EXISTS ai_title_guard (token TEXT PRIMARY KEY, eligible INTEGER NOT NULL)` },
          {
            sql: `INSERT INTO temp.ai_title_guard (token,eligible)
                  SELECT ?,EXISTS (
                    SELECT 1 FROM notes WHERE id=? AND content_hash=? AND body_md=?
                      AND (title_source='ai' OR title='') AND ai_excluded=0 AND deleted_at IS NULL
                  )`,
            params: [token, id, note.contentHash, note.bodyMd],
          },
          ...statements,
        ]);
        const [guard] = await ctx.db.select<{ eligible: number }>(
          'SELECT eligible FROM temp.ai_title_guard WHERE token=?',
          [token],
        );
        await ctx.db.execute('DELETE FROM temp.ai_title_guard WHERE token=?', [token]);
        if (guard?.eligible) {
          ctx.emit({ tables: ['notes', 'note_links'], ids: [id] });
          return;
        }
        // A competing body edit may leave an AI-owned title eligible. Re-plan
        // its hash from that body, never replace the body with the old snapshot.
      }
      throw new Error('AI title conflicted repeatedly; retry the operation');
    },
    async setPinned(id, pinned) {
      await commitWrite(
        ctx,
        [{ sql: 'UPDATE notes SET pinned=?,updated_at=? WHERE id=?', params: [pinned, ctx.now(), id] }],
        ['notes'],
        [id],
      );
    },
    async setPrivate(id, isPrivate) {
      for (let attempt = 0; attempt < 3; attempt++) {
        const snapshot = await entitySnapshot(ctx.db);
        const normalized = await indexNormalization(ctx.db);
        await requireNote(id);
        const now = ctx.now();
        const token = newId();
        const statements: Statement[] = entityGuard(snapshot, token);
        if (isPrivate) {
          statements.push(
            {
              sql: `UPDATE notes SET ai_excluded=1, ai_status='skipped',
              ai_hash=NULL, ai_summary=NULL, ai_key_points=NULL, ai_insight=NULL,
              ai_language=NULL, ai_error=NULL, ai_updated_at=NULL,
              ai_category_id=NULL, ai_project_id=NULL,
              category_source='user', project_source='user', updated_at=? WHERE id=?`,
              params: [now, id],
            },
            { sql: "DELETE FROM note_topics WHERE note_id=? AND source='ai'", params: [id] },
            { sql: "DELETE FROM note_people WHERE note_id=? AND source='ai'", params: [id] },
            { sql: "DELETE FROM note_links WHERE (src_id=? OR dst_id=?) AND kind='ai'", params: [id, id] },
            { sql: "DELETE FROM action_items WHERE note_id=? AND state='open'", params: [id] },
            // The brief goes stale through the notes_private_stales_brief trigger (migration 002).
            { sql: "DELETE FROM ai_jobs WHERE target_id=? AND status IN ('queued','running')", params: [id] },
          );

          // Resolve the project at commit, not from a possibly stale note read.
          // OR IGNORE also skips the null target when the note has no project.
          const briefJob = enqueueJobStatement('project_brief', id, now, now);
          statements.push(
            {
              ...briefJob,
              sql: briefJob.sql.replace(
                "?, ?, ?, 'queued'",
                "?, ?, (SELECT project_id FROM notes WHERE id=?), 'queued'",
              ),
            },
            relationshipIndexStatement({ noteId: id }, normalized),
          );
        } else {
          statements.push(
            {
              sql: "UPDATE notes SET ai_excluded=0,ai_status='queued',updated_at=? WHERE id=?",
              params: [now, id],
            },
            enqueueJobStatement('classify', id, now, now),
          );
        }
        statements.push({ sql: 'DELETE FROM temp.data_plan_guard WHERE token=?', params: [token] });
        try {
          await commitWrite(ctx, statements, [...tables, 'action_items', 'ai_jobs', 'projects'], [id]);
        } catch (error) {
          if (isPlanningConflict(error)) continue;
          throw error;
        }
        return;
      }
      throw new Error('Filing entities changed repeatedly while setting note privacy');
    },
    async setAiState(id, state) {
      await commitWrite(
        ctx,
        [
          {
            sql: 'UPDATE notes SET ai_status=?,ai_error=? WHERE id=? AND ai_excluded=0 AND deleted_at IS NULL',
            params: [state.status, state.error ?? null, id],
          },
        ],
        ['notes'],
        [id],
      );
    },
    async trash(id) {
      await commitWrite(
        ctx,
        [
          { sql: 'UPDATE notes SET deleted_at=?,updated_at=? WHERE id=?', params: [ctx.now(), ctx.now(), id] },
          { sql: "DELETE FROM ai_jobs WHERE target_id=? AND status IN ('queued','running')", params: [id] },
        ],
        ['notes', 'ai_jobs'],
        [id],
      );
    },
    async restore(id) {
      await commitWrite(
        ctx,
        [{ sql: 'UPDATE notes SET deleted_at=NULL,updated_at=? WHERE id=?', params: [ctx.now(), id] }],
        ['notes'],
        [id],
      );
    },
    async purge(id) {
      // Re-check the trash state at commit: an Undo (⌘Z) may have restored the note since the dialog opened.
      const trashed = 'EXISTS (SELECT 1 FROM notes WHERE id=? AND deleted_at IS NOT NULL)';
      await commitWrite(
        ctx,
        [
          { sql: `DELETE FROM notes_fts WHERE note_id=? AND ${trashed}`, params: [id, id] },
          { sql: `DELETE FROM ai_jobs WHERE target_id=? AND ${trashed}`, params: [id, id] },
          { sql: 'DELETE FROM notes WHERE id=? AND deleted_at IS NOT NULL', params: [id] },
        ],
        [...tables, 'note_versions', 'action_items', 'tasks', 'ai_jobs', 'ai_requests', 'ai_actions'],
        [id],
      );
    },
    async purgeTrashedBefore(before) {
      const rows = await ctx.db.select<{ id: string }>('SELECT id FROM notes WHERE deleted_at<?', [before]);
      if (!rows.length) return 0;
      const expired = 'EXISTS (SELECT 1 FROM notes WHERE id=? AND deleted_at<?)';
      const statements = rows.flatMap((r) => [
        { sql: `DELETE FROM notes_fts WHERE note_id=? AND ${expired}`, params: [r.id, r.id, before] },
        { sql: `DELETE FROM ai_jobs WHERE target_id=? AND ${expired}`, params: [r.id, r.id, before] },
        { sql: 'DELETE FROM notes WHERE id=? AND deleted_at<?', params: [r.id, before] },
      ]);
      await commitWrite(
        ctx,
        statements,
        [...tables, 'note_versions', 'action_items', 'tasks', 'ai_jobs', 'ai_requests', 'ai_actions'],
        rows.map((r) => r.id),
      );
      return rows.length;
    },
    list: (filter, page) => listRows(filter, page.limit, page.offset),
    async count(filter) {
      const w = noteWhere(filter);
      const [r] = await ctx.db.select<{ n: number }>(`SELECT count(*) n FROM notes n WHERE ${w.sql}`, w.params);
      return r!.n;
    },
    async categoryDistribution(filter) {
      const w = noteWhere(filter);
      return ctx.db.select(
        `SELECT n.category_id AS categoryId,count(*) count FROM notes n WHERE ${w.sql} GROUP BY n.category_id`,
        w.params,
      );
    },
    async personDistribution(filter) {
      const w = noteWhere(filter);
      return ctx.db.select(
        `SELECT np.person_id AS personId,count(*) count FROM notes n JOIN note_people np ON np.note_id=n.id WHERE ${w.sql} GROUP BY np.person_id`,
        w.params,
      );
    },
    listTrash: () => listRows({}, -1, 0, true),
    async findByTitlePrefix(prefix, limit = 10) {
      const rows = await ctx.db.select<{ id: string; title: string; updatedAt: number }>(
        'SELECT id,title,updated_at AS updatedAt FROM notes WHERE deleted_at IS NULL ORDER BY updated_at DESC,rowid DESC',
      );
      return rows.filter((r) => normalizeForSearch(r.title).startsWith(normalizeForSearch(prefix))).slice(0, limit);
    },
    async filingAccuracy() {
      const [r] = await ctx.db.select<{ total: number; kept: number }>(
        'SELECT count(*) total,coalesce(sum(category_id=ai_category_id),0) kept FROM notes WHERE ai_category_id IS NOT NULL AND deleted_at IS NULL',
      );
      return r!;
    },
  };
  return repo;
}
