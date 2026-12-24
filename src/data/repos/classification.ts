import { generateKeyBetween } from 'fractional-indexing';
import { newId } from '../../lib/ids';
import { noteContentHash } from '../../lib/hash';
import { normalizeForSearch, slugHandle } from '../../lib/normalize';
import type { Statement } from '../db';
import type { Category, ClassificationOutcome, Person, Project } from '../types';
import { PALETTE } from '../types';
import { createCategoriesRepo } from './categories';
import { createPeopleRepo } from './people';
import { createProjectsRepo } from './projects';
import {
  commitWrite,
  createNotesRepo,
  aiTitleStatements,
  leastUsedColor,
  entitySnapshot,
  entityGuard,
  indexNormalization,
  relationshipIndexStatement,
  isPlanningConflict,
} from './notes';
import { enqueueJobStatement } from './shared';
import type { ClassificationRepo, RepoContext } from './types';

interface ClassificationStatement extends Statement {
  contentGuard?: boolean;
}
/**
 * Capture eligibility inside the transaction, so a privacy change made while
 * planning cannot leave any derived AI rows behind. Accept only our generated DML.
 */
async function applyIfPublic(
  ctx: RepoContext,
  noteId: string,
  contentHash: string,
  snapshot: string,
  statements: ClassificationStatement[],
): Promise<boolean> {
  const token = newId();
  const guarded = statements.map((statement) => {
    const gate = `EXISTS (SELECT 1 FROM temp.classification_guard WHERE token=? AND eligible=1${statement.contentGuard ? ' AND content_current=1' : ''})`;
    let sql = statement.sql;
    const conflict = sql.indexOf(' ON CONFLICT');
    const suffix = conflict >= 0 ? sql.slice(conflict) : '';
    if (conflict >= 0) sql = sql.slice(0, conflict);
    const values = sql.match(/^(INSERT[\s\S]*?) VALUES \(([\s\S]*)\)$/);
    if (values) sql = `${values[1]} SELECT ${values[2]} WHERE ${gate}`;
    else if (/^(?:INSERT|UPDATE|DELETE)\b/.test(sql) && /\bWHERE\b/.test(sql)) sql += ` AND ${gate}`;
    else throw new Error('Unsupported classification write shape');
    return { sql: sql + suffix, params: [...(statement.params ?? []), token] };
  });
  await ctx.db.batch([
    ...entityGuard(snapshot, token),
    {
      sql: 'CREATE TEMP TABLE IF NOT EXISTS classification_guard (token TEXT PRIMARY KEY, eligible INTEGER NOT NULL, content_current INTEGER NOT NULL)',
    },
    {
      sql: 'INSERT INTO temp.classification_guard (token,eligible,content_current) SELECT ?,EXISTS (SELECT 1 FROM notes WHERE id=? AND ai_excluded=0 AND deleted_at IS NULL),EXISTS (SELECT 1 FROM notes WHERE id=? AND content_hash=?)',
      params: [token, noteId, noteId, contentHash],
    },
    ...guarded,
    { sql: 'DELETE FROM temp.data_plan_guard WHERE token=?', params: [token] },
  ]);
  const [guard] = await ctx.db.select<{ eligible: number }>(
    'SELECT eligible FROM temp.classification_guard WHERE token=?',
    [token],
  );
  await ctx.db.execute('DELETE FROM temp.classification_guard WHERE token=?', [token]);
  return guard?.eligible === 1;
}

export function createClassificationRepo(ctx: RepoContext): ClassificationRepo {
  return {
    async contextForAi() {
      const categories = (await createCategoriesRepo(ctx).list()).map(({ id, name, description }) => ({
        id,
        name,
        description,
      }));
      const projects = [];
      for (const { id, name, aliases, description } of await createProjectsRepo(ctx).list()) {
        const topics = await ctx.db.select<{ name: string }>(
          'SELECT t.name FROM topics t JOIN note_topics nt ON nt.topic_id=t.id JOIN notes n ON n.id=nt.note_id WHERE n.project_id=? AND n.deleted_at IS NULL AND n.ai_excluded=0 GROUP BY t.id ORDER BY count(*) DESC,t.name LIMIT 3',
          [id],
        );
        projects.push({ id, name, aliases, description, topTopics: topics.map((t) => t.name) });
      }
      const people = (await createPeopleRepo(ctx).list()).map(({ id, name, handle, isTeamMember }) => ({
        id,
        name,
        handle,
        isTeamMember,
      }));
      const topics = await ctx.db.select<{ name: string }>(
        'SELECT t.name FROM topics t JOIN note_topics nt ON nt.topic_id=t.id JOIN notes n ON n.id=nt.note_id WHERE n.deleted_at IS NULL AND n.ai_excluded=0 GROUP BY t.id ORDER BY count(*) DESC,t.name LIMIT 200',
      );
      return { categories, projects, people, topics: topics.map((t) => t.name) };
    },
    async apply(noteId, input) {
      // A changed entity dictionary invalidates normalization/deduplication
      // planning. Roll back the whole attempt and plan again from the winner.
      for (let attempt = 0; attempt < 3; attempt++) {
        const snapshot = await entitySnapshot(ctx.db);
        const normalized = await indexNormalization(ctx.db);
        const outcome: ClassificationOutcome = { createdCategory: null, createdProject: null, projectNeedsBrief: null };
        const note = await createNotesRepo(ctx).get(noteId);
        if (!note || note.aiExcluded) return outcome;
        const now = ctx.now(),
          short = note.bodyMd.trim().length < 12;
        const statements: ClassificationStatement[] = [];
        const categories = await createCategoriesRepo(ctx).list();
        let category: Category | null = categories.find((c) => c.id === input.category.existingId) ?? null;
        if (!input.category.existingId && input.category.newName?.trim()) {
          category =
            categories.find((c) => normalizeForSearch(c.name) === normalizeForSearch(input.category.newName!)) ?? null;
          if (!category && categories.length < 12) {
            const [last] = await ctx.db.select<{ position: string }>(
              'SELECT position FROM categories ORDER BY position DESC LIMIT 1',
            );
            category = {
              id: newId(),
              name: input.category.newName.trim(),
              description: '',
              color: await leastUsedColor(ctx.db, 'categories'),
              position: generateKeyBetween(last?.position ?? null, null),
              createdBy: 'ai',
              createdAt: now,
              updatedAt: now,
              archivedAt: null,
            };
            statements.push({
              sql: `INSERT INTO categories (id,name,description,color,position,created_by,created_at,updated_at)
                  SELECT ?,?,?,?,?,'ai',?,?
                  WHERE (SELECT count(*) FROM categories WHERE archived_at IS NULL)<12`,
              params: [category.id, category.name, category.description, category.color, category.position, now, now],
            });
            outcome.createdCategory = category;
          }
          if (!category) category = categories.find((c) => c.id === input.category.fallbackId) ?? null;
        }
        let project: Project | null = null;
        if (!short && input.project && input.project.confidence >= 0.75) {
          const projects = await createProjectsRepo(ctx).list({ status: 'all' });
          project = projects.find((p) => p.id === input.project!.existingId) ?? null;
          if (!input.project.existingId && input.project.newName?.trim()) {
            const name = input.project.newName.trim();
            project =
              projects.find((p) =>
                [p.name, ...p.aliases].some((n) => normalizeForSearch(n) === normalizeForSearch(name)),
              ) ?? null;
            if (!project) {
              project = {
                id: newId(),
                name,
                aliases: [],
                description: input.project.newDescription ?? '',
                color: await leastUsedColor(ctx.db, 'projects'),
                status: 'active',
                briefMd: null,
                briefUpdatedAt: null,
                briefNoteCount: 0,
                createdBy: 'ai',
                createdAt: now,
                updatedAt: now,
              };
              statements.push({
                sql: "INSERT INTO projects (id,name,description,color,created_by,created_at,updated_at) VALUES (?,?,?,?,'ai',?,?)",
                params: [project.id, project.name, project.description, project.color, now, now],
              });
              outcome.createdProject = project;
            }
          }
        }
        const finalProjectId = note.projectSource === 'user' ? note.projectId : (project?.id ?? null);
        // The hash the note will have if the AI title lands; ai_hash must match it (PRODUCT F5 §2), or the
        // title write itself reads as "changed since classified" and triggers a second, paid classify.
        // Only when the body the model saw is still the stored one: a newer user edit stays unclassified.
        let titledHash = input.classifiedHash;
        if (!short && (!note.title || note.titleSource === 'ai') && input.title !== note.title) {
          if (note.contentHash === input.classifiedHash) titledHash = await noteContentHash(input.title, note.bodyMd);
          statements.push(
            ...(await aiTitleStatements(ctx, note, input.title)).map((statement) => ({
              ...statement,
              contentGuard: true,
            })),
          );
        }
        // Resolve the chosen category and the cap fallback from committed rows.
        const categoryId = category?.id ?? null;
        const fallbackId =
          !input.category.existingId && input.category.newName?.trim() ? (input.category.fallbackId ?? null) : null;
        const categoryChoice = `(SELECT id FROM categories
        WHERE archived_at IS NULL AND id IN (?,?)
        ORDER BY CASE WHEN id=? THEN 0 ELSE 1 END LIMIT 1)`;
        statements.push({
          sql: `UPDATE notes SET
          category_id=CASE WHEN category_source='user' THEN category_id ELSE ${categoryChoice} END,
          category_source=CASE WHEN category_source='user' THEN 'user' ELSE 'ai' END,
          ai_category_id=${categoryChoice},
          project_id=CASE WHEN project_source='user' THEN project_id ELSE ? END,
          project_source=CASE WHEN project_source='user' THEN 'user' ELSE 'ai' END,
          ai_project_id=?, ai_status='done', ai_hash=CASE WHEN content_hash=? THEN content_hash ELSE ? END,
          ai_summary=?, ai_key_points=?,
          ai_insight=?, ai_language=?, ai_error=NULL, ai_updated_at=?, updated_at=?
          WHERE id=? AND ai_excluded=0 AND deleted_at IS NULL`,
          params: [
            categoryId,
            fallbackId,
            categoryId,
            categoryId,
            fallbackId,
            categoryId,
            project?.id ?? null,
            project?.id ?? null,
            titledHash,
            input.classifiedHash,
            short ? null : input.summary,
            short ? null : JSON.stringify(input.keyPoints),
            short ? null : input.insight,
            short ? null : input.language,
            now,
            now,
            noteId,
          ],
        });
        statements.push(
          { sql: "DELETE FROM note_people WHERE note_id=? AND source='ai'", params: [noteId] },
          { sql: "DELETE FROM note_topics WHERE note_id=? AND source='ai'", params: [noteId] },
          { sql: "DELETE FROM action_items WHERE note_id=? AND state='open'", params: [noteId] },
        );
        const allPeople = await createPeopleRepo(ctx).list();
        if (!short) {
          for (const personInput of input.people) {
            let person = allPeople.find((p) => p.id === personInput.existingId);
            if (!person && personInput.existingId) continue;
            const q = normalizeForSearch(personInput.name.replace(/^@/, ''));
            if (!person)
              person = allPeople.find((p) => normalizeForSearch(p.name) === q || normalizeForSearch(p.handle) === q);
            if (!person && q) {
              const base = slugHandle(personInput.name) || 'person';
              let handle = base,
                suffix = 2;
              while (allPeople.some((p) => p.handle === handle)) handle = `${base}-${suffix++}`;
              const colorCounts = new Map(
                PALETTE.map((color) => [color, allPeople.filter((p) => p.color === color).length]),
              );
              const color = PALETTE.reduce((best, color) =>
                colorCounts.get(color)! < colorCounts.get(best)! ? color : best,
              );
              const created: Person = {
                id: newId(),
                name: personInput.name.trim(),
                handle,
                role: '',
                color,
                isTeamMember: false,
                createdBy: 'ai',
                createdAt: now,
                updatedAt: now,
                archivedAt: null,
              };
              statements.push({
                sql: "INSERT INTO people (id,name,handle,color,created_by,created_at,updated_at) VALUES (?,?,?,?,'ai',?,?)",
                params: [created.id, created.name, created.handle, created.color, now, now],
              });
              normalized.people[`${created.name}\n${created.handle}`] = normalizeForSearch(
                `${created.name} ${created.handle}`,
              );
              person = { ...created, noteCount: 0, openTaskCount: 0 };
              allPeople.push(person);
            }
            if (person) {
              statements.push({
                sql: "INSERT OR IGNORE INTO note_people (note_id,person_id,source) VALUES (?,?,'ai')",
                params: [noteId, person.id],
              });
            }
          }
          const existingTopics = await ctx.db.select<{ name: string }>('SELECT name FROM topics');
          const canonicalTopics = new Map(existingTopics.map((t) => [normalizeForSearch(t.name), t.name]));
          for (const proposed of [
            ...new Set(input.topics.map((t) => t.trim().toLocaleLowerCase('tr')).filter(Boolean)),
          ]) {
            const key = normalizeForSearch(proposed);
            const topic = canonicalTopics.get(key) ?? proposed;
            canonicalTopics.set(key, topic);
            normalized.topics[topic] = normalizeForSearch(topic);
            statements.push(
              { sql: 'INSERT OR IGNORE INTO topics (id,name) VALUES (?,?)', params: [newId(), topic] },
              {
                sql: "INSERT OR IGNORE INTO note_topics (note_id,topic_id,source) SELECT ?,id,'ai' FROM topics WHERE name=? COLLATE NOCASE",
                params: [noteId, topic],
              },
            );
          }
          const kept = await ctx.db.select<{ title: string }>(
            "SELECT title FROM action_items WHERE note_id=? AND state<>'open'",
            [noteId],
          );
          const seen = new Set(kept.map((a) => normalizeForSearch(a.title)));
          for (const action of input.actionItems) {
            const key = normalizeForSearch(action.title);
            if (!key || seen.has(key)) continue;
            seen.add(key);
            const assignee = action.assigneeName
              ? allPeople
                  .filter((p) =>
                    [p.name, p.handle, p.name.split(' ')[0]!].some(
                      (n) => normalizeForSearch(n) === normalizeForSearch(action.assigneeName!.replace(/^@/, '')),
                    ),
                  )
                  .sort((a, b) => Number(b.isTeamMember) - Number(a.isTeamMember))[0]
              : null;
            statements.push({
              sql: 'INSERT INTO action_items (id,note_id,title,assignee_person_id,due_date,created_at) VALUES (?,?,?,?,?,?)',
              params: [newId(), noteId, action.title, assignee?.id ?? null, action.dueDate, now],
            });
          }
        }
        statements.push(relationshipIndexStatement({ noteId }, normalized));
        statements.push(enqueueJobStatement('link', noteId, now, now));
        if (finalProjectId) {
          const [counts] = await ctx.db.select<{ n: number }>(
            "SELECT count(*) n FROM notes WHERE project_id=? AND id<>? AND ai_status='done' AND ai_excluded=0 AND deleted_at IS NULL",
            [finalProjectId, noteId],
          );
          const existing =
            outcome.createdProject?.id === finalProjectId
              ? outcome.createdProject
              : await createProjectsRepo(ctx).get(finalProjectId);
          if (existing && counts!.n + 1 - existing.briefNoteCount >= 3) {
            outcome.projectNeedsBrief = finalProjectId;
            statements.push(enqueueJobStatement('project_brief', finalProjectId, now, now));
          }
        }
        try {
          if (!(await applyIfPublic(ctx, noteId, note.contentHash, snapshot, statements))) {
            return { createdCategory: null, createdProject: null, projectNeedsBrief: null };
          }
        } catch (error) {
          if (isPlanningConflict(error)) continue;
          throw error;
        }
        ctx.emit({
          tables: [
            'notes',
            'categories',
            'projects',
            'people',
            'topics',
            'note_people',
            'note_topics',
            'note_links',
            'note_versions',
            'action_items',
            'ai_jobs',
          ],
          ids: [noteId],
        });
        return outcome;
      }
      throw new Error('Classification planning conflicted repeatedly; retry the job');
    },
    async undoCreatedEntity(noteId, entity) {
      const column = entity.kind === 'category' ? 'category' : 'project';
      const table = entity.kind === 'category' ? 'categories' : 'projects';
      await commitWrite(
        ctx,
        [
          {
            sql: `UPDATE notes SET ${column}_id=NULL,${column}_source=NULL,updated_at=? WHERE id=? AND ${column}_id=? AND ${column}_source='ai'`,
            params: [ctx.now(), noteId, entity.id],
          },
          {
            sql: `DELETE FROM ${table} WHERE id=? AND created_by='ai' AND NOT EXISTS (SELECT 1 FROM notes WHERE ${column}_id=?)${entity.kind === 'project' ? ' AND NOT EXISTS (SELECT 1 FROM tasks WHERE project_id=?)' : ''}`,
            params: entity.kind === 'project' ? [entity.id, entity.id, entity.id] : [entity.id, entity.id],
          },
        ],
        ['notes', table],
        [noteId, entity.id],
      );
    },
  };
}
