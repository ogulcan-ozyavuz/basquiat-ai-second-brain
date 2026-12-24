import { newId } from '../../lib/ids';
import { normalizeForSearch } from '../../lib/normalize';
import type { Project, ProjectWithCount, PersonRef } from '../types';
import { commitWrite, domainRow, leastUsedColor } from './notes';
import type { ProjectsRepo, RepoContext } from './types';

export function createProjectsRepo(ctx: RepoContext): ProjectsRepo {
  const repo: ProjectsRepo = {
    async list(opts) {
      const status = opts?.status ?? 'active';
      const rows = await ctx.db.select(
        `SELECT p.*,(SELECT count(*) FROM notes n WHERE n.project_id=p.id AND n.deleted_at IS NULL) note_count,(SELECT max(created_at) FROM notes n WHERE n.project_id=p.id AND n.deleted_at IS NULL) last_note_at FROM projects p ${status === 'all' ? '' : 'WHERE p.status=?'} ORDER BY last_note_at DESC,p.name`,
        status === 'all' ? [] : [status],
      );
      return rows.map((r) => domainRow<ProjectWithCount>(r));
    },
    async get(id) {
      const [r] = await ctx.db.select('SELECT * FROM projects WHERE id=?', [id]);
      return r ? domainRow<Project>(r) : null;
    },
    async create(input) {
      const id = newId(),
        now = ctx.now();
      await commitWrite(
        ctx,
        [
          {
            sql: 'INSERT INTO projects (id,name,aliases,description,color,created_by,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?)',
            params: [
              id,
              input.name,
              JSON.stringify(input.aliases ?? []),
              input.description ?? '',
              input.color ?? (await leastUsedColor(ctx.db, 'projects')),
              input.createdBy,
              now,
              now,
            ],
          },
        ],
        ['projects'],
        [id],
      );
      return (await repo.get(id))!;
    },
    async update(id, patch) {
      const current = await repo.get(id);
      if (!current) throw new Error('Project not found');
      const next = { ...current, ...patch };
      await commitWrite(
        ctx,
        [
          {
            sql: 'UPDATE projects SET name=?,aliases=?,description=?,color=?,status=?,updated_at=? WHERE id=?',
            params: [next.name, JSON.stringify(next.aliases), next.description, next.color, next.status, ctx.now(), id],
          },
        ],
        ['projects'],
        [id],
      );
      return (await repo.get(id))!;
    },
    async merge(sourceId, targetId) {
      if (sourceId === targetId) throw new Error('Cannot merge a project into itself');
      const source = await repo.get(sourceId),
        target = await repo.get(targetId);
      if (!source || !target) throw new Error('Project not found');
      const names = new Set<string>();
      const aliases = [...target.aliases, source.name, ...source.aliases].filter((name) => {
        const key = normalizeForSearch(name);
        if (names.has(key) || key === normalizeForSearch(target.name)) return false;
        names.add(key);
        return true;
      });
      await commitWrite(
        ctx,
        [
          { sql: 'UPDATE notes SET project_id=? WHERE project_id=?', params: [targetId, sourceId] },
          { sql: 'UPDATE notes SET ai_project_id=? WHERE ai_project_id=?', params: [targetId, sourceId] },
          { sql: 'UPDATE tasks SET project_id=? WHERE project_id=?', params: [targetId, sourceId] },
          {
            sql: 'UPDATE projects SET aliases=?,brief_note_count=0,updated_at=? WHERE id=?',
            params: [JSON.stringify(aliases), ctx.now(), targetId],
          },
          { sql: "DELETE FROM ai_jobs WHERE target_id=? AND kind='project_brief'", params: [sourceId] },
          { sql: 'DELETE FROM projects WHERE id=?', params: [sourceId] },
        ],
        ['projects', 'notes', 'tasks', 'ai_jobs'],
        [sourceId, targetId],
      );
    },
    async findByNameOrAlias(name) {
      const q = normalizeForSearch(name);
      return (
        (await repo.list({ status: 'all' })).find((p) =>
          [p.name, ...p.aliases].some((n) => normalizeForSearch(n) === q),
        ) ?? null
      );
    },
    async matchPrefix(query, limit = 20) {
      const q = normalizeForSearch(query);
      return (await repo.list())
        .filter((p) => [p.name, ...p.aliases].some((n) => normalizeForSearch(n).startsWith(q)))
        .slice(0, limit);
    },
    async setBrief(id, briefMd, noteCount, sourceNoteIds) {
      // Check and write in one statement: a note made private, trashed or moved while the brief was being
      // written must not let this brief become servable (the triggers already reset the count).
      const marks = sourceNoteIds.map(() => '?').join(',') || 'NULL';
      await commitWrite(
        ctx,
        [
          {
            sql: `UPDATE projects SET brief_md=?,brief_note_count=?,brief_updated_at=?,updated_at=? WHERE id=?
              AND (SELECT COUNT(*) FROM notes WHERE id IN (${marks}) AND project_id=? AND ai_excluded=0
                AND deleted_at IS NULL) = ?`,
            params: [briefMd, noteCount, ctx.now(), ctx.now(), id, ...sourceNoteIds, id, sourceNoteIds.length],
          },
        ],
        ['projects'],
        [id],
      );
    },
    async classifiedNoteCount(id) {
      const [r] = await ctx.db.select<{ n: number }>(
        "SELECT count(*) n FROM notes WHERE project_id=? AND deleted_at IS NULL AND ai_excluded=0 AND ai_status='done'",
        [id],
      );
      return r!.n;
    },
    async overviewForAi(id, opts) {
      const project = await repo.get(id);
      if (!project) throw new Error('Project not found');
      const [count] = await ctx.db.select<{ n: number }>(
        'SELECT count(*) n FROM notes WHERE project_id=? AND deleted_at IS NULL AND ai_excluded=0',
        [id],
      );
      const people = await ctx.db.select<PersonRef & { noteCount: number }>(
        'SELECT p.id,p.name,p.handle,p.color,count(*) noteCount FROM people p JOIN note_people np ON np.person_id=p.id JOIN notes n ON n.id=np.note_id WHERE n.project_id=? AND n.deleted_at IS NULL AND n.ai_excluded=0 GROUP BY p.id ORDER BY noteCount DESC',
        [id],
      );
      const timeline = await ctx.db.select<{ noteId: string; date: number; title: string; summary: string }>(
        `
        SELECT id noteId, created_at date, title, coalesce(ai_summary, substr(body_md,1,300)) summary
        FROM (
          SELECT id, created_at, title, ai_summary, body_md FROM notes
          WHERE project_id=? AND deleted_at IS NULL AND ai_excluded=0
          ORDER BY created_at DESC, id DESC LIMIT ?
        )
        ORDER BY created_at ASC, id ASC
      `,
        [id, opts?.limit ?? 50],
      );
      return { project, noteCount: count!.n, people, timeline };
    },
  };
  return repo;
}
