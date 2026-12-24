import { NoteConflictError } from '../../data/repos';
import { noteContentHash } from '../../lib/hash';
import type { AiAction, Id, FilingState, Citation } from '../../data/types';
import { cached, errorText, truncate, visible, type AiDeps } from '../deps';
import { agentLoop, type AgentTool } from '../agentLoop';
import { createReadTools, assertSourcesAvailable } from '../ask/tools';
import { actionsPrompt } from '../prompts/actions';
import { actionSchemas, type ActionTool } from './tools';
import { needsReview } from './policy';
import { normalizeForSearch } from '../../lib/normalize';
export type NoteActionEvent =
  | { type: 'text'; delta: string }
  | { type: 'action'; action: AiAction }
  | { type: 'done'; responseMd: string }
  | { type: 'error'; message: string };
async function requireNote(id: string, deps: Pick<AiDeps, 'repos'>) {
  const note = await deps.repos.notes.get(id);
  if (!visible(note)) throw new Error('Note is unavailable to AI');
  return note;
}
type MutationHooks = {
  before(inverse: unknown | null): Promise<void>;
  after(inverse: unknown): Promise<void>;
};

export async function executeAction(
  tool: ActionTool,
  input: unknown,
  noteId: string,
  deps: Pick<AiDeps, 'repos'>,
  approved = false,
  hooks?: MutationHooks,
  /** replace_note: the content hash the model read and the review diff showed; a later edit is a conflict. */
  baseContentHash?: string,
): Promise<{ review?: string; inverse?: unknown }> {
  const note = await requireNote(noteId, deps);
  const { repos } = deps;
  const category = async (name: string) =>
    (await repos.categories.list()).find((c) => normalizeForSearch(c.name) === normalizeForSearch(name)) ?? null;
  const filing = async (c: string | undefined, p: string | null | undefined) => ({
    category: c ? await category(c) : null,
    project: p ? await repos.projects.findByNameOrAlias(p) : null,
  });
  const mutate = async (inverse: unknown | null, apply: () => Promise<unknown>) => {
    await hooks?.before(inverse);
    const actualInverse = await apply();
    await hooks?.after(actualInverse);
    return { inverse: actualInverse };
  };
  switch (tool) {
    case 'append_to_note':
    case 'replace_note': {
      const value =
        tool === 'append_to_note' ? actionSchemas.append_to_note.parse(input) : actionSchemas.replace_note.parse(input);
      if (tool === 'replace_note' && !approved) return { review: 'Review replacement' };
      if (baseContentHash !== undefined && note.contentHash !== baseContentHash) throw new NoteConflictError(noteId);
      const version = await repos.versions.snapshot(noteId, 'before_ai_edit');
      const patch =
        'markdown' in value
          ? { bodyMd: note.bodyMd + '\n\n' + value.markdown }
          : {
              ...(value.title !== undefined ? { title: value.title } : {}),
              ...(value.body_md !== undefined ? { bodyMd: value.body_md } : {}),
            };
      const inverse = {
        restore_version_id: version.id,
        expectedContentHash: await noteContentHash(patch.title ?? note.title, patch.bodyMd ?? note.bodyMd),
      };
      return mutate(inverse, async () => {
        // A snapshot taken after an intervening edit must not become this edit's inverse.
        if (version.title !== note.title || version.bodyMd !== note.bodyMd) throw new NoteConflictError(noteId);
        const changed = await repos.notes.update(noteId, patch, { expectedContentHash: note.contentHash });
        return { ...inverse, expectedContentHash: changed.contentHash };
      });
    }
    case 'set_filing': {
      const value = actionSchemas.set_filing.parse(input);
      const found = await filing(value.category, value.project);
      const newEntity = !!((value.category && !found.category) || (value.project && !found.project));
      if (
        !approved &&
        needsReview(tool, note, {
          newEntity,
          category: value.category !== undefined,
          project: value.project !== undefined,
        })
      )
        return { review: 'Review filing change' };
      const previous: FilingState = {
        categoryId: note.categoryId,
        categorySource: note.categorySource,
        projectId: note.projectId,
        projectSource: note.projectSource,
      };
      const expected = {
        categoryId: value.category === undefined ? note.categoryId : (found.category?.id ?? null),
        projectId: value.project === undefined ? note.projectId : (found.project?.id ?? null),
      };
      return mutate(newEntity ? null : { previous, expected }, async () => {
        const c =
          found.category ??
          (value.category ? await repos.categories.create({ name: value.category, createdBy: 'ai' }) : null);
        const p =
          found.project ??
          (value.project ? await repos.projects.create({ name: value.project, createdBy: 'ai' }) : null);
        const patch = {
          ...(value.category !== undefined ? { categoryId: c?.id ?? null } : {}),
          ...(value.project !== undefined ? { projectId: p?.id ?? null } : {}),
        };
        const inverse = { previous, expected: { ...expected, ...patch } };
        if (newEntity) await hooks?.before(inverse);
        const changed = await repos.notes.setFiling(noteId, patch, approved ? 'user' : 'ai');
        return { previous, expected: { categoryId: changed.categoryId, projectId: changed.projectId } };
      });
    }
    case 'create_task': {
      const value = actionSchemas.create_task.parse(input);
      let assignee = value.assignee_handle ? await repos.people.resolve(value.assignee_handle) : null;
      if (value.assignee_handle && (!assignee || !assignee.isTeamMember) && !approved)
        return { review: 'Add ' + value.assignee_handle + ' to team?' };
      return mutate(null, async () => {
        if (value.assignee_handle && (!assignee || !assignee.isTeamMember)) {
          assignee = assignee
            ? await repos.people.update(assignee.id, { isTeamMember: true })
            : await repos.people.create({
                name: value.assignee_handle,
                handle: value.assignee_handle.replace(/^@/, ''),
                isTeamMember: true,
                createdBy: 'ai',
              });
        }
        // Create APIs allocate their own IDs: persist the inverse immediately after the returned row.
        const task = await repos.tasks.create({
          title: value.title,
          bodyMd: value.body_md,
          assigneeId: assignee?.id ?? null,
          projectId: note.projectId,
          sourceNoteId: noteId,
          dueDate: value.due_date,
          priority: value.priority,
          createdVia: 'ai',
        });
        return {
          delete_task_id: task.id,
          expectedUpdatedAt: task.updatedAt,
          expectedLastActivityAt: task.lastActivityAt,
        };
      });
    }
    case 'create_note': {
      const value = actionSchemas.create_note.parse(input);
      const found = await filing(value.category, value.project);
      if (!approved && ((value.category && !found.category) || (value.project && !found.project)))
        return { review: 'Review new filing entities' };
      return mutate(null, async () => {
        const c =
          found.category ??
          (value.category ? await repos.categories.create({ name: value.category, createdBy: 'ai' }) : null);
        const p =
          found.project ??
          (value.project ? await repos.projects.create({ name: value.project, createdBy: 'ai' }) : null);
        const created = await repos.notes.create({
          title: value.title,
          bodyMd: value.body_md,
          source: 'ai',
          categoryId: c?.id ?? null,
          projectId: p?.id ?? null,
          filingBy: 'ai',
          enqueueClassify: true,
        });
        // Content hash, not updated_at: the follow-up classification bumps updated_at without any user edit.
        return { trash_note_id: created.id, expectedContentHash: created.contentHash };
      });
    }
    case 'link_notes': {
      const value = actionSchemas.link_notes.parse(input);
      await requireNote(value.target_note_id, deps);
      if (value.target_note_id === noteId) throw new Error('Cannot link a note to itself');
      const graph = await repos.graph.build();
      const source = 'note:' + noteId,
        target = 'note:' + value.target_note_id;
      if (
        graph.edges.some(
          (edge) =>
            edge.kind === 'manual' &&
            ((edge.source === source && edge.target === target) || (edge.source === target && edge.target === source)),
        )
      )
        throw new Error('These notes are already linked');
      return mutate(null, async () => {
        const link = await repos.links.addManual(noteId, value.target_note_id, value.reason);
        return { delete_link_id: link.id };
      });
    }
    default:
      throw new Error('Not a mutation tool');
  }
}
export async function runNoteActions(
  input: { noteId: Id; prompt: string; signal?: AbortSignal; onEvent(e: NoteActionEvent): void },
  deps: AiDeps,
): Promise<{ requestId: Id }> {
  const note = await requireNote(input.noteId, deps);
  input.signal?.throwIfAborted();
  const request = await deps.repos.aiLog.createRequest({ noteId: input.noteId, prompt: input.prompt });
  let responseMd = '';
  try {
    const context = await deps.repos.classification.contextForAi();
    const sources: Citation[] = [];
    const reads = await createReadTools(deps, { kind: 'all' }, sources);
    const tools: Record<string, AgentTool> = {};
    for (const [name, schema] of Object.entries(actionSchemas)) {
      const key = name as ActionTool;
      tools[name] = {
        schema,
        description: name.replaceAll('_', ' '),
        execute: async (value) => {
          await requireNote(input.noteId, deps);
          input.signal?.throwIfAborted();
          if (name === 'search_notes') {
            const query = actionSchemas.search_notes.parse(value);
            return reads[name].execute({ ...query, limit: query.limit ?? 10 });
          }
          if (name === 'get_notes') return reads[name].execute(value);
          let action: AiAction | undefined;
          let mutated = false;
          try {
            const result = await executeAction(key, value, input.noteId, deps, false, {
              before: async (inverse) => {
                if (!action)
                  action = await deps.repos.aiLog.addAction(request.id, {
                    tool: name,
                    input: value,
                    inverse,
                    state: 'proposed',
                  });
                else {
                  await deps.repos.aiLog.setActionState(action.id, 'proposed', inverse);
                  action = { ...action, inverse };
                }
              },
              after: async (inverse) => {
                mutated = true;
                await deps.repos.aiLog.setActionState(action!.id, 'applied', inverse);
                action = { ...action!, state: 'applied', inverse };
              },
            });
            if (!action)
              action = await deps.repos.aiLog.addAction(request.id, {
                tool: name,
                input: value,
                inverse: {
                  reviewReason: result.review,
                  // What the model read and the review diff shows; Apply refuses if the note moved on.
                  ...(key === 'replace_note' ? { baseContentHash: note.contentHash } : {}),
                },
                state: 'proposed',
              });
            input.onEvent({ type: 'action', action });
            return { state: action.state, actionId: action.id, ...(result.review ? { review: result.review } : {}) };
          } catch (error) {
            if (action && !mutated) {
              if (error instanceof NoteConflictError) {
                const review = 'The note changed while AI was working';
                const inverse = { ...((action.inverse as Record<string, unknown>) ?? {}), reviewReason: review };
                await deps.repos.aiLog.setActionState(action.id, 'proposed', inverse);
                input.onEvent({ type: 'action', action: { ...action, state: 'proposed', inverse } });
                return { state: 'proposed', actionId: action.id, review };
              }
              await deps.repos.aiLog.setActionState(action.id, 'rejected');
              input.onEvent({ type: 'action', action: { ...action, state: 'rejected' } });
            }
            throw error;
          }
        },
      };
    }
    responseMd = await agentLoop({
      client: deps.client,
      model: deps.models.smart,
      feature: 'note_actions',
      signal: input.signal,
      system: [
        cached(actionsPrompt + ' Today: ' + deps.today() + '. Time zone: ' + deps.timeZone),
        cached(
          JSON.stringify({
            note: {
              id: note.id,
              title: note.title,
              body: truncate(note.bodyMd, 20000),
              category: note.categoryId,
              project: note.projectId,
              people: note.people,
              language: note.aiLanguage,
            },
            categories: context.categories,
            projects: context.projects,
            team: context.people.filter((p) => p.isTeamMember),
          }),
        ),
      ],
      messages: [{ role: 'user', content: input.prompt }],
      tools,
      beforeCall: async () => {
        await requireNote(input.noteId, deps);
        await assertSourcesAvailable(deps, sources);
      },
      onText: (delta) => {
        responseMd += delta;
        input.onEvent({ type: 'text', delta });
      },
    });
    await deps.repos.aiLog.finishRequest(request.id, { status: 'done', responseMd });
    input.onEvent({ type: 'done', responseMd });
  } catch (e) {
    await deps.repos.aiLog.finishRequest(request.id, {
      status: input.signal?.aborted ? 'cancelled' : 'failed',
      responseMd,
    });
    input.onEvent({ type: 'error', message: errorText(e) });
  }
  return { requestId: request.id };
}
const applying = new WeakMap<AiDeps['repos'], Map<Id, Promise<void>>>();
export async function applyProposedAction(actionId: Id, deps: Pick<AiDeps, 'repos'>): Promise<void> {
  let pending = applying.get(deps.repos);
  if (!pending) {
    pending = new Map();
    applying.set(deps.repos, pending);
  }
  const existing = pending.get(actionId);
  if (existing) return existing;
  const operation = (async () => {
    let action = await deps.repos.aiLog.getAction(actionId);
    if (!action) throw new Error('Action is missing');
    if (action.state !== 'proposed') return;
    const request = await deps.repos.aiLog.getRequest(action.requestId);
    if (!request?.noteId) throw new Error('Action note is missing');
    if (!Object.hasOwn(actionSchemas, action.tool)) throw new Error('Unknown tool');
    const key = action.tool as ActionTool;
    const value = actionSchemas[key].parse(action.input);
    let mutated = false;
    const baseContentHash =
      key === 'replace_note' ? (action.inverse as { baseContentHash?: string } | null)?.baseContentHash : undefined;
    try {
      await executeAction(
        key,
        value,
        request.noteId,
        deps,
        true,
        {
          before: async (inverse) => {
            await deps.repos.aiLog.setActionState(actionId, 'proposed', inverse);
            action = { ...action!, inverse };
          },
          after: async (inverse) => {
            mutated = true;
            await deps.repos.aiLog.setActionState(actionId, 'applied', inverse);
          },
        },
        baseContentHash,
      );
    } catch (error) {
      if (!mutated) {
        if (error instanceof NoteConflictError) {
          await deps.repos.aiLog.setActionState(actionId, 'proposed', {
            ...((action.inverse as Record<string, unknown>) ?? {}),
            ...(baseContentHash ? { baseContentHash } : {}),
            reviewReason: baseContentHash
              ? 'The note changed since AI proposed this'
              : 'The note changed while AI was working',
          });
          return;
        }
        await deps.repos.aiLog.setActionState(actionId, 'rejected');
      }
      throw error;
    }
  })();
  pending.set(actionId, operation);
  try {
    await operation;
  } finally {
    pending.delete(actionId);
  }
}
export async function rejectProposedAction(actionId: Id, deps: Pick<AiDeps, 'repos'>) {
  const action = await deps.repos.aiLog.getAction(actionId);
  if (!action || action.state !== 'proposed') throw new Error('Action is not proposed');
  await deps.repos.aiLog.setActionState(actionId, 'rejected');
}
