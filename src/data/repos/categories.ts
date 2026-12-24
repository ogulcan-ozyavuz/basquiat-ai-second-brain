import { generateKeyBetween } from 'fractional-indexing';
import { newId } from '../../lib/ids';
import type { Category, CategoryWithCount } from '../types';
import { commitWrite, domainRow, leastUsedColor } from './notes';
import { enqueueJobStatement } from './shared';
import type { CategoriesRepo, RepoContext } from './types';

export const DEFAULT_CATEGORIES = [
  ['Work', 'violet', 'My job: projects, meetings, decisions, plans, stakeholders, product and engineering topics.'],
  ['Personal', 'emerald', 'Life outside work: health, family, home, money, errands, travel, feelings.'],
  ['Ideas', 'tangerine', 'Raw ideas, product thoughts and things to explore later.'],
  ['Team & People', 'fuchsia', 'Managing my team: 1:1s, feedback, hiring, performance, growth, team health.'],
  ['Learning', 'azure', 'Things I read, watched or learned: books, articles, courses, talks.'],
] as const;

export function createCategoriesRepo(ctx: RepoContext): CategoriesRepo {
  const repo: CategoriesRepo = {
    async list(opts) {
      const rows = await ctx.db.select(
        `SELECT c.*, (SELECT count(*) FROM notes n WHERE n.category_id=c.id AND n.deleted_at IS NULL) note_count FROM categories c ${opts?.includeArchived ? '' : 'WHERE c.archived_at IS NULL'} ORDER BY c.position,c.id`,
      );
      return rows.map((r) => domainRow<CategoryWithCount>(r));
    },
    async get(id) {
      const [r] = await ctx.db.select('SELECT * FROM categories WHERE id=?', [id]);
      return r ? domainRow<Category>(r) : null;
    },
    async create(input) {
      const id = newId(),
        now = ctx.now();
      const [last] = await ctx.db.select<{ position: string }>(
        'SELECT position FROM categories ORDER BY position DESC LIMIT 1',
      );
      await commitWrite(
        ctx,
        [
          {
            sql: 'INSERT INTO categories (id,name,description,color,position,created_by,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?)',
            params: [
              id,
              input.name,
              input.description ?? '',
              input.color ?? (await leastUsedColor(ctx.db, 'categories')),
              generateKeyBetween(last?.position ?? null, null),
              input.createdBy,
              now,
              now,
            ],
          },
        ],
        ['categories'],
        [id],
      );
      return (await repo.get(id))!;
    },
    async update(id, patch) {
      const current = await repo.get(id);
      if (!current) throw new Error('Category not found');
      await commitWrite(
        ctx,
        [
          {
            sql: 'UPDATE categories SET name=?,description=?,color=?,updated_at=? WHERE id=?',
            params: [
              patch.name ?? current.name,
              patch.description ?? current.description,
              patch.color ?? current.color,
              ctx.now(),
              id,
            ],
          },
        ],
        ['categories'],
        [id],
      );
      return (await repo.get(id))!;
    },
    async reorder(id, beforeId, afterId) {
      const before = beforeId ? await repo.get(beforeId) : null,
        after = afterId ? await repo.get(afterId) : null;
      await commitWrite(
        ctx,
        [
          {
            sql: 'UPDATE categories SET position=?,updated_at=? WHERE id=?',
            params: [generateKeyBetween(before?.position ?? null, after?.position ?? null), ctx.now(), id],
          },
        ],
        ['categories'],
        [id],
      );
    },
    async archive(id) {
      const now = ctx.now();
      const notes = await ctx.db.select<{ id: string; ai_excluded: number }>(
        'SELECT id,ai_excluded FROM notes WHERE category_id=? AND deleted_at IS NULL',
        [id],
      );
      await commitWrite(
        ctx,
        [
          { sql: 'UPDATE categories SET archived_at=?,updated_at=? WHERE id=?', params: [now, now, id] },
          {
            sql: "UPDATE notes SET category_id=NULL,category_source=NULL,ai_status=CASE WHEN ai_excluded=1 THEN 'skipped' ELSE 'queued' END WHERE category_id=?",
            params: [id],
          },
          ...notes.filter((n) => !n.ai_excluded).map((n) => enqueueJobStatement('classify', n.id, now, now)),
        ],
        ['categories', 'notes', 'ai_jobs'],
        [id, ...notes.map((n) => n.id)],
      );
    },
    async seedDefaults() {
      if ((await ctx.db.select('SELECT id FROM categories LIMIT 1')).length) return;
      let position: string | null = null;
      const now = ctx.now();
      const statements = DEFAULT_CATEGORIES.map(([name, color, description]) => {
        position = generateKeyBetween(position, null);
        return {
          sql: "INSERT INTO categories (id,name,description,color,position,created_by,created_at,updated_at) VALUES (?,?,?,?,?,'system',?,?)",
          params: [newId(), name, description, color, position, now, now],
        };
      });
      await commitWrite(ctx, statements, ['categories']);
    },
  };
  return repo;
}
