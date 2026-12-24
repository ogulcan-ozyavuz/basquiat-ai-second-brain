import { newId } from '../../lib/ids';
import { normalizeForSearch, slugHandle } from '../../lib/normalize';
import type { Person, PersonWithCounts } from '../types';
import {
  commitWrite,
  domainRow,
  leastUsedColor,
  entitySnapshot,
  entityGuard,
  indexNormalization,
  relationshipIndexStatement,
  isPlanningConflict,
} from './notes';
import { PersonHasOpenTasksError, type PeopleRepo, type RepoContext } from './types';

export function createPeopleRepo(ctx: RepoContext): PeopleRepo {
  async function uniqueHandle(name: string, id?: string): Promise<string> {
    const base = slugHandle(name) || 'person';
    let value = base,
      suffix = 2;
    while (
      (await ctx.db.select('SELECT id FROM people WHERE handle=? COLLATE NOCASE AND id<>?', [value, id ?? ''])).length
    )
      value = `${base}-${suffix++}`;
    return value;
  }
  const repo: PeopleRepo = {
    async list(opts) {
      const rows = await ctx.db.select(
        `SELECT p.*,(SELECT count(*) FROM note_people np JOIN notes n ON n.id=np.note_id WHERE np.person_id=p.id AND n.deleted_at IS NULL) note_count,(SELECT count(*) FROM tasks t WHERE t.assignee_id=p.id AND t.deleted_at IS NULL AND t.status<>'done') open_task_count FROM people p WHERE 1=1 ${opts?.includeArchived ? '' : 'AND p.archived_at IS NULL'} ${opts?.teamOnly ? 'AND p.is_team_member=1' : ''} ORDER BY p.name,p.id`,
      );
      return rows.map((r) => domainRow<PersonWithCounts>(r));
    },
    async get(id) {
      const [r] = await ctx.db.select('SELECT * FROM people WHERE id=?', [id]);
      return r ? domainRow<Person>(r) : null;
    },
    async create(input) {
      const id = newId(),
        now = ctx.now();
      await commitWrite(
        ctx,
        [
          {
            sql: 'INSERT INTO people (id,name,handle,role,color,is_team_member,created_by,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?)',
            params: [
              id,
              input.name,
              await uniqueHandle(input.handle ?? input.name),
              input.role ?? '',
              input.color ?? (await leastUsedColor(ctx.db, 'people')),
              input.isTeamMember,
              input.createdBy,
              now,
              now,
            ],
          },
        ],
        ['people'],
        [id],
      );
      return (await repo.get(id))!;
    },
    async update(id, patch) {
      for (let attempt = 0; attempt < 3; attempt++) {
        const snapshot = await entitySnapshot(ctx.db);
        const normalized = await indexNormalization(ctx.db);
        const current = await repo.get(id);
        if (!current) throw new Error('Person not found');
        if (patch.isTeamMember === false) {
          const [row] = await ctx.db.select<{ n: number }>(
            "SELECT count(*) n FROM tasks WHERE assignee_id=? AND deleted_at IS NULL AND status<>'done'",
            [id],
          );
          if (row!.n) throw new PersonHasOpenTasksError(row!.n);
        }
        const next = {
          ...current,
          ...patch,
          handle: patch.handle === undefined ? current.handle : await uniqueHandle(patch.handle, id),
        };
        normalized.people[`${next.name}\n${next.handle}`] = normalizeForSearch(`${next.name} ${next.handle}`);
        const token = newId();
        try {
          await ctx.db.batch([
            ...entityGuard(snapshot, token),
            {
              sql: `UPDATE people
                    SET name=?,handle=?,role=?,color=?,is_team_member=?,updated_at=?
                    WHERE id=?`,
              params: [next.name, next.handle, next.role, next.color, next.isTeamMember, ctx.now(), id],
            },
            relationshipIndexStatement({ personId: id }, normalized),
            { sql: 'DELETE FROM temp.data_plan_guard WHERE token=?', params: [token] },
          ]);
        } catch (error) {
          if (isPlanningConflict(error)) continue;
          throw error;
        }
        ctx.emit({ tables: ['people', 'notes'], ids: [id] });
        return (await repo.get(id))!;
      }
      throw new Error('Person update conflicted repeatedly; retry the edit');
    },
    async archive(id) {
      const [r] = await ctx.db.select<{ n: number }>(
        "SELECT count(*) n FROM tasks WHERE assignee_id=? AND status<>'done' AND deleted_at IS NULL",
        [id],
      );
      if (r!.n) throw new PersonHasOpenTasksError(r!.n);
      await commitWrite(
        ctx,
        [{ sql: 'UPDATE people SET archived_at=?,updated_at=? WHERE id=?', params: [ctx.now(), ctx.now(), id] }],
        ['people'],
        [id],
      );
    },
    async search(query, opts) {
      const q = normalizeForSearch(query.replace(/^@/, ''));
      return (await repo.list({ teamOnly: opts?.teamOnly }))
        .filter(
          (p) =>
            normalizeForSearch(p.handle).startsWith(q) ||
            normalizeForSearch(p.name)
              .split(' ')
              .some((word) => word.startsWith(q)) ||
            normalizeForSearch(p.name).startsWith(q),
        )
        .slice(0, opts?.limit ?? 20);
    },
    async resolve(query) {
      const q = normalizeForSearch(query.replace(/^@/, ''));
      return (
        (await repo.list())
          .filter((p) => [p.handle, p.name, p.name.split(' ')[0]!].some((s) => normalizeForSearch(s) === q))
          .sort((a, b) => Number(b.isTeamMember) - Number(a.isTeamMember) || a.id.localeCompare(b.id))[0] ?? null
      );
    },
  };
  return repo;
}
