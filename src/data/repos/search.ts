import { normalizeForSearch } from '../../lib/normalize';
import type { SqlValue } from '../db';
import { plainSnippet } from '../extract';
import type { SearchHit, TaskStatus, PersonRef } from '../types';
import { noteWhere } from './notes';
import { createPeopleRepo } from './people';
import { createProjectsRepo } from './projects';
import type { SearchRepo, RepoContext } from './types';

export function searchSnippet(body: string, terms: string[]): Pick<SearchHit, 'snippet' | 'highlights'> {
  const original = plainSnippet(body, Number.MAX_SAFE_INTEGER);
  let folded = '';
  const positions: number[] = [];
  for (let i = 0; i < original.length;) {
    const char = String.fromCodePoint(original.codePointAt(i)!);
    const normalized = /\s/u.test(char) ? ' ' : normalizeForSearch(char);
    for (const c of normalized) {
      folded += c;
      positions.push(i);
    }
    i += char.length;
  }
  const ranges: Array<[number, number]> = [];
  for (const term of terms) {
    let start = 0,
      index: number;
    while (term && (index = folded.indexOf(term, start)) >= 0) {
      const last = positions[index + term.length - 1]!;
      ranges.push([positions[index]!, last + (original.codePointAt(last)! > 0xffff ? 2 : 1)]);
      start = index + term.length;
    }
  }
  ranges.sort((a, b) => a[0] - b[0]);
  const start = Math.max(0, (ranges[0]?.[0] ?? 0) - 50);
  const snippet = original.slice(start, start + 160);
  const highlights: Array<[number, number]> = [];
  for (const [a, b] of ranges) {
    if (a < start || a >= start + snippet.length) continue;
    const range: [number, number] = [a - start, Math.min(b - start, snippet.length)];
    const previous = highlights.at(-1);
    if (previous && previous[1] >= range[0]) previous[1] = Math.max(previous[1], range[1]);
    else highlights.push(range);
  }
  return { snippet, highlights };
}

export function createSearchRepo(ctx: RepoContext, options: { fts5?: boolean } = {}): SearchRepo {
  let hasFts = options.fts5;
  const repo: SearchRepo = {
    async notes(query, opts) {
      const tokens = [...query.matchAll(/"([^"]+)"|([^\s"]+)/g)].flatMap((m) => {
        const value = normalizeForSearch(m[1] ?? m[2]!)
          .replace(/[^\p{L}\p{N}\s]/gu, ' ')
          .trim();
        if (!value) return [];
        return m[1] ? [{ value, phrase: true }] : value.split(/\s+/).map((value) => ({ value, phrase: false }));
      });
      if (!tokens.length || opts?.filter?.noteIds?.length === 0) return [];
      if (hasFts === undefined) {
        const [r] = await ctx.db.select<{ sql: string }>("SELECT sql FROM sqlite_master WHERE name='notes_fts'");
        hasFts = Boolean(r?.sql.includes('VIRTUAL TABLE'));
      }
      const where = noteWhere(opts?.filter ?? {});
      const params: SqlValue[] = [...where.params];
      const clauses = [where.sql];
      if (opts?.forAi) clauses.push('n.ai_excluded=0');
      if (opts?.filter?.noteIds) {
        clauses.push(`n.id IN (${opts.filter.noteIds.map(() => '?').join(',')})`);
        params.push(...opts.filter.noteIds);
      }
      let order = 'n.created_at DESC';
      if (hasFts) {
        clauses.push('notes_fts MATCH ?');
        params.push(tokens.map((t) => `"${t.value.replace(/"/g, '""')}"${t.phrase ? '' : '*'}`).join(' AND '));
        order = 'bm25(notes_fts,0,10,1,4,3),n.created_at DESC';
      } else {
        for (const token of tokens) {
          clauses.push(
            "(notes_fts.title || ' ' || notes_fts.body || ' ' || notes_fts.topics || ' ' || notes_fts.people) LIKE ? ESCAPE '\\'",
          );
          params.push(`%${token.value.replace(/[\\%_]/g, '\\$&')}%`);
        }
        order = 'CASE WHEN notes_fts.title LIKE ? THEN 0 ELSE 1 END,n.created_at DESC';
        params.push(`%${tokens[0]!.value}%`);
      }
      const rows = await ctx.db.select<{
        noteId: string;
        title: string;
        body: string;
        categoryId: string | null;
        projectId: string | null;
        createdAt: number;
        summary: string | null;
      }>(
        `SELECT n.id noteId,n.title,n.body_md body,n.category_id categoryId,n.project_id projectId,n.created_at createdAt,n.ai_summary summary FROM notes_fts JOIN notes n ON n.id=notes_fts.note_id WHERE ${clauses.join(' AND ')} ORDER BY ${order} LIMIT ?`,
        [...params, opts?.limit ?? 30],
      );
      return rows.map(({ body, ...row }) => ({
        ...row,
        ...searchSnippet(
          body,
          tokens.map((t) => t.value),
        ),
      }));
    },
    async palette(query) {
      const q = normalizeForSearch(query);
      const tasks = await ctx.db.select<{ id: string; title: string; status: TaskStatus; assignee_id: string | null }>(
        'SELECT id,title,status,assignee_id FROM tasks WHERE deleted_at IS NULL ORDER BY updated_at DESC',
      );
      const peopleRepo = createPeopleRepo(ctx);
      const matches = [];
      for (const task of tasks.filter((t) => normalizeForSearch(t.title).includes(q)).slice(0, 10)) {
        const person = task.assignee_id ? await peopleRepo.get(task.assignee_id) : null;
        const assignee: PersonRef | null = person
          ? { id: person.id, name: person.name, handle: person.handle, color: person.color }
          : null;
        matches.push({ id: task.id, title: task.title, status: task.status, assignee });
      }
      return {
        notes: await repo.notes(query, { limit: 10 }),
        tasks: matches,
        projects: await createProjectsRepo(ctx).matchPrefix(query, 10),
        people: await peopleRepo.search(query, { limit: 10 }),
      };
    },
  };
  return repo;
}
