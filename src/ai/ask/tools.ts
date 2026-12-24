import { normalizeForSearch } from '../../lib/normalize';
import { stripImageSyntax } from '../../data/extract';
import { z } from 'zod';
import type { ChatScope, Citation, NoteDetail, SearchFilter } from '../../data/types';
import { visible, truncate, type AiDeps } from '../deps';
import { date } from '../schemas';
import type { AgentTool } from '../agentLoop';
export async function assertSourcesAvailable(deps: AiDeps, citations: Citation[]) {
  for (const citation of citations) {
    if (citation.kind === 'note') {
      if (!visible(await deps.repos.notes.get(citation.id))) throw new Error('A source note is unavailable to AI');
    } else {
      const task = await deps.repos.tasks.get(citation.id);
      if (
        !task ||
        task.deletedAt !== null ||
        (task.sourceNoteId && !visible(await deps.repos.notes.get(task.sourceNoteId)))
      )
        throw new Error('A source task is unavailable to AI');
    }
  }
}
const text = z.string().trim().min(1);
export const askSchemas = {
  search_notes: z
    .object({
      query: text,
      project: text.optional(),
      person: text.optional(),
      category: text.optional(),
      from: date.optional(),
      to: date.optional(),
      limit: z.number().int().min(1).max(20).optional(),
    })
    .strict(),
  get_notes: z.object({ ids: z.array(text).max(8) }).strict(),
  list_tasks: z
    .object({
      assignee: text.optional(),
      status: z.enum(['todo', 'in_progress', 'blocked', 'done']).optional(),
      project: text.optional(),
      due_before: date.optional(),
    })
    .strict(),
  project_overview: z.object({ project: text }).strict(),
  list_entities: z.object({ kind: z.enum(['projects', 'people', 'categories']) }).strict(),
};
export async function createReadTools(
  deps: AiDeps,
  scope: ChatScope,
  allowed: Citation[],
): Promise<Record<string, AgentTool>> {
  const { repos } = deps;
  let neighborhood: Set<string> | undefined;
  if (scope.kind === 'note') {
    const root = await repos.notes.get(scope.id);
    if (!visible(root)) throw new Error('Note is unavailable to AI');
    const graph = await repos.graph.build();
    let frontier = new Set(['note:' + scope.id]);
    const visited = new Set(frontier);
    for (let depth = 0; depth < 2; depth++) {
      const next = new Set<string>();
      for (const edge of graph.edges) {
        if (frontier.has(edge.source) && !visited.has(edge.target)) next.add(edge.target);
        if (frontier.has(edge.target) && !visited.has(edge.source)) next.add(edge.source);
      }
      for (const id of next) visited.add(id);
      frontier = next;
    }
    neighborhood = new Set([...visited].filter((id) => id.startsWith('note:')).map((id) => id.slice(5)));
  }
  const inScope = (n: NoteDetail) =>
    visible(n) &&
    (scope.kind !== 'project' || n.projectId === scope.id) &&
    (scope.kind !== 'person' || n.people.some((p) => p.id === scope.id)) &&
    (!neighborhood || neighborhood.has(n.id));
  const remember = (kind: Citation['kind'], id: string) => {
    if (!allowed.some((c) => c.kind === kind && c.id === id)) allowed.push({ kind, id });
  };
  const load = async (ids: string[]) => (await repos.notes.getMany(ids, { forAi: true })).filter(inScope);
  const projectId = async (value: string) => {
    const project = (await repos.projects.get(value)) ?? (await repos.projects.findByNameOrAlias(value));
    if (!project) throw new Error('Unknown project');
    return project.id;
  };
  const personId = async (value: string) => {
    const person = (await repos.people.get(value)) ?? (await repos.people.resolve(value));
    if (!person) throw new Error('Unknown person');
    return person.id;
  };
  const fields = (n: NoteDetail) => ({
    id: n.id,
    title: n.title,
    date: n.createdAt,
    category: n.categoryId,
    project: n.projectId,
    people: n.people.map((p) => ({ id: p.id, name: p.name })),
  });
  return {
    search_notes: {
      schema: askSchemas.search_notes,
      description: 'Search notes within the active scope',
      async execute(input) {
        const v = askSchemas.search_notes.parse(input);
        const filter: SearchFilter = {};
        if (v.project) filter.projectId = await projectId(v.project);
        if (v.person) filter.personId = await personId(v.person);
        if (v.category) {
          const categories = await repos.categories.list();
          const name = normalizeForSearch(v.category);
          const category = categories.find((c) => c.id === v.category || normalizeForSearch(c.name) === name);
          if (!category) throw new Error('Unknown category');
          filter.categoryId = category.id;
        }
        if (v.from) filter.from = Date.parse(v.from);
        if (v.to) filter.to = Date.parse(v.to) + 86399999;
        if (scope.kind === 'project') {
          if (filter.projectId && filter.projectId !== scope.id) return [];
          filter.projectId = scope.id;
        }
        if (scope.kind === 'person') {
          if (filter.personId && filter.personId !== scope.id) return [];
          filter.personId = scope.id;
        }
        if (neighborhood) filter.noteIds = [...neighborhood];
        const hits = await repos.search.notes(v.query, { limit: v.limit ?? 20, filter, forAi: true });
        const notes = await load(hits.map((h) => h.noteId));
        return notes
          .filter(
            (n) =>
              (!filter.projectId || n.projectId === filter.projectId) &&
              (!filter.personId || n.people.some((p) => p.id === filter.personId)) &&
              (!filter.categoryId || n.categoryId === filter.categoryId) &&
              (filter.from === undefined || n.createdAt >= filter.from) &&
              (filter.to === undefined || n.createdAt <= filter.to),
          )
          .slice(0, v.limit ?? 20)
          .map((n) => {
            remember('note', n.id);
            return { ...fields(n), snippet: truncate(stripImageSyntax(n.bodyMd), 160), summary: n.aiSummary };
          });
      },
    },
    get_notes: {
      schema: askSchemas.get_notes,
      description: 'Read notes within the active scope',
      async execute(input) {
        const v = askSchemas.get_notes.parse(input);
        return (await load(v.ids)).map((n) => {
          remember('note', n.id);
          return { ...fields(n), body: truncate(stripImageSyntax(n.bodyMd), 6000) };
        });
      },
    },
    list_tasks: {
      schema: askSchemas.list_tasks,
      description: 'List tasks within the active scope',
      async execute(input) {
        const v = askSchemas.list_tasks.parse(input);
        let assignee = v.assignee === 'me' ? 'me' : v.assignee ? await personId(v.assignee) : undefined;
        let project = v.project ? await projectId(v.project) : undefined;
        if (scope.kind === 'project') {
          if (project && project !== scope.id) return [];
          project = scope.id;
        }
        if (scope.kind === 'person') {
          if (assignee && assignee !== scope.id) return [];
          assignee = scope.id;
        }
        const tasks = await repos.tasks.queryForAi({
          assignee,
          status: v.status,
          projectId: project,
          dueBefore: v.due_before,
        });
        const result = [];
        for (const task of tasks) {
          if (
            task.deletedAt !== null ||
            (assignee === 'me' ? task.assigneeId !== null : assignee && task.assigneeId !== assignee) ||
            (project && task.projectId !== project)
          )
            continue;
          if (task.sourceNoteId) {
            const source = await repos.notes.get(task.sourceNoteId);
            if (!visible(source) || (neighborhood && !neighborhood.has(source.id))) continue;
          } else if (neighborhood) continue;
          const last = (await repos.taskUpdates.list(task.id)).at(-1);
          remember('task', task.id);
          result.push({
            id: task.id,
            title: task.title,
            status: task.status,
            assignee: task.assignee?.handle ?? 'me',
            due_date: task.dueDate,
            project: task.projectName,
            last_update: last ? { kind: last.kind, body_md: truncate(last.body, 6000), at: last.createdAt } : null,
          });
        }
        return result;
      },
    },
    project_overview: {
      schema: askSchemas.project_overview,
      description: 'Read a scoped project timeline',
      async execute(input) {
        const v = askSchemas.project_overview.parse(input);
        const id = await projectId(v.project);
        if (scope.kind === 'project' && id !== scope.id) return { timeline: [] };
        const overview = await repos.projects.overviewForAi(id, { limit: 100 });
        const notes = (await load(overview.timeline.map((n) => n.noteId)))
          .filter((n) => n.projectId === id)
          .sort((a, b) => a.createdAt - b.createdAt)
          .slice(0, 100);
        // A privacy toggle invalidates briefNoteCount. Narrow scopes must not receive a project-wide brief.
        const brief =
          (scope.kind === 'all' || scope.kind === 'project') &&
          overview.project.briefNoteCount > 0 &&
          notes.length === overview.timeline.length
            ? overview.project.briefMd
            : null;
        return {
          brief_md: brief,
          note_count: scope.kind === 'all' || scope.kind === 'project' ? overview.noteCount : notes.length,
          people: [...new Set(notes.flatMap((n) => n.people.map((p) => p.name)))],
          timeline: notes.map((n) => {
            remember('note', n.id);
            return { note_id: n.id, date: n.createdAt, title: n.title, summary: n.aiSummary };
          }),
        };
      },
    },
    list_entities: {
      schema: askSchemas.list_entities,
      description: 'List filing entity names and ids within the active scope',
      async execute(input) {
        const { kind } = askSchemas.list_entities.parse(input);
        const rows =
          kind === 'projects'
            ? await repos.projects.list()
            : kind === 'people'
              ? await repos.people.list()
              : await repos.categories.list();
        if (scope.kind === 'all') return rows.map((row) => ({ id: row.id, name: row.name }));
        const entityIds = new Set<string>();
        const collect = (notes: NoteDetail[]) => {
          for (const note of notes) {
            if (kind === 'projects' && note.projectId) entityIds.add(note.projectId);
            if (kind === 'categories' && note.categoryId) entityIds.add(note.categoryId);
            if (kind === 'people') for (const person of note.people) entityIds.add(person.id);
          }
        };
        if (neighborhood) {
          collect(await load([...neighborhood]));
        } else {
          const filter = scope.kind === 'project' ? { projectId: scope.id } : { personId: scope.id };
          for (let offset = 0; ; offset += 200) {
            const page = await repos.notes.list(filter, { offset, limit: 200 });
            collect(
              await load(page.filter((note) => !note.aiExcluded && note.deletedAt === null).map((note) => note.id)),
            );
            if (page.length < 200) break;
          }
        }
        return rows.filter((row) => entityIds.has(row.id)).map((row) => ({ id: row.id, name: row.name }));
      },
    },
  };
}
