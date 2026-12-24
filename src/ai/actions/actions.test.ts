import { NoteConflictError } from '../../data/repos';
import { describe, expect, it, vi } from 'vitest';
import type { Repos } from '../../data/repos/types';
import type { AiAction, AiRequest, Note, NoteDetail, TaskCard, Category, Project, Person } from '../../data/types';
import { setup, note } from '../testing/fixtures';
import { reply, toolReply } from '../testing/fakeClient';
import { executeAction, runNoteActions, applyProposedAction, rejectProposedAction } from './run';
import { undoAction, undoRequest } from './undo';
function actionSetup() {
  const base = setup();
  let current: NoteDetail = { ...note };
  let sequence = 0;
  const actions: AiAction[] = [];
  const request: AiRequest = { id: 'r', noteId: 'n', prompt: 'Do', responseMd: null, status: 'running', createdAt: 1 };
  let task: TaskCard = {
    id: 'task',
    title: 'Task',
    bodyMd: '',
    status: 'todo',
    position: 'a0',
    assigneeId: null,
    projectId: null,
    sourceNoteId: 'n',
    dueDate: null,
    priority: 'normal',
    createdVia: 'ai',
    createdAt: 1,
    updatedAt: 1,
    lastActivityAt: 1,
    completedAt: null,
    deletedAt: null,
    assignee: null,
    projectName: null,
    projectColor: null,
    sourceNoteTitle: null,
    updateCount: 0,
  };
  const notes: Pick<Repos['notes'], 'get' | 'getMany' | 'update' | 'create' | 'setFiling' | 'restoreFiling' | 'trash'> =
    {
      get: vi.fn(async (id) => (id === 'created' ? { ...current, id } : current)),
      getMany: async () => [],
      update: vi.fn(async (_id, patch) => {
        current = { ...current, ...patch };
        return current;
      }),
      create: vi.fn(async (input) => ({ ...note, id: 'created', title: input.title ?? '', bodyMd: input.bodyMd })),
      setFiling: vi.fn(async (_id, patch, by) => {
        current = {
          ...current,
          ...patch,
          ...(patch.categoryId !== undefined ? { categorySource: by } : {}),
          ...(patch.projectId !== undefined ? { projectSource: by } : {}),
        };
        return current;
      }),
      restoreFiling: vi.fn(async (_id, previous, expected) => {
        if (current.categoryId !== expected.categoryId || current.projectId !== expected.projectId) return false;
        current = { ...current, ...previous };
        return true;
      }),
      trash: vi.fn(async () => {}),
    };
  const versions: Pick<Repos['versions'], 'snapshot' | 'restore'> = {
    snapshot: vi.fn<Repos['versions']['snapshot']>(async () => ({
      id: 'version',
      noteId: 'n',
      title: current.title,
      bodyMd: current.bodyMd,
      reason: 'before_ai_edit',
      createdAt: 1,
    })),
    restore: vi.fn(async () => ({ ...note })),
  };
  const tasks: Pick<Repos['tasks'], 'create' | 'get' | 'remove'> = {
    create: vi.fn(async (input) => {
      task = { ...task, ...input };
      return task;
    }),
    get: vi.fn(async () => task),
    remove: vi.fn(async () => {}),
  };
  const aiLog: Pick<
    Repos['aiLog'],
    | 'getAction'
    | 'getRequest'
    | 'createRequest'
    | 'finishRequest'
    | 'addAction'
    | 'setActionState'
    | 'actionsForRequest'
  > = {
    getAction: async (id) => actions.find((a) => a.id === id) ?? null,
    getRequest: async () => request,
    createRequest: async () => request,
    finishRequest: vi.fn(async (_id, result) => {
      Object.assign(request, result);
    }),
    addAction: async (requestId, input) => {
      const action: AiAction = {
        id: 'a' + ++sequence,
        requestId,
        ...input,
        createdAt: sequence,
        appliedAt: input.state === 'applied' ? 1 : null,
      };
      actions.push(action);
      return action;
    },
    setActionState: vi.fn(async (id, state, inverse) => {
      const a = actions.find((a) => a.id === id)!;
      a.state = state;
      if (inverse !== undefined) a.inverse = inverse;
    }),
    actionsForRequest: async () => actions,
  };
  const categories: Pick<Repos['categories'], 'list' | 'create'> = {
    list: async () => [{ id: 'c', name: 'Work' } as Category & { noteCount: number }],
    create: vi.fn(async (input) => ({ id: 'new-c', ...input }) as Category),
  };
  const projects: Pick<Repos['projects'], 'findByNameOrAlias' | 'create'> = {
    findByNameOrAlias: async (name) => (name === 'Existing' ? ({ id: 'p', name } as Project) : null),
    create: vi.fn(async (input) => ({ id: 'new-p', ...input }) as Project),
  };
  const people: Pick<Repos['people'], 'resolve' | 'create' | 'update'> = {
    resolve: async () => null,
    create: vi.fn(async (input) => ({ id: 'person', ...input }) as Person),
    update: vi.fn(async () => ({ id: 'person', isTeamMember: true }) as Person),
  };
  const links: Pick<Repos['links'], 'addManual' | 'remove'> = {
    addManual: vi.fn<Repos['links']['addManual']>(async (srcId, dstId, reason) => ({
      id: 'link',
      srcId,
      dstId,
      reason,
      kind: 'manual',
      strength: 1,
      status: 'active',
      createdAt: 1,
      dstTitle: null,
    })),
    remove: vi.fn(async () => {}),
  };
  Object.assign(base.deps.repos, { notes, versions, tasks, aiLog, categories, projects, people, links });
  base.deps.repos.graph = { build: async () => ({ nodes: [], edges: [] }) };
  return {
    ...base,
    notes,
    versions,
    tasks,
    aiLog,
    categories,
    projects,
    people,
    links,
    actions,
    request,
    setNote: (patch: Partial<Note>) => {
      current = { ...current, ...patch };
    },
    setTask: (patch: Partial<TaskCard>) => {
      task = { ...task, ...patch };
    },
  };
}
describe('note actions', () => {
  it('auto_applies_additive_tools with inverse recipes for each', async () => {
    const s = actionSetup();
    expect(await executeAction('append_to_note', { markdown: 'Extra' }, 'n', s.deps)).toMatchObject({
      inverse: { restore_version_id: 'version' },
    });
    expect(s.notes.update).toHaveBeenCalledWith(
      'n',
      { bodyMd: note.bodyMd + '\n\nExtra' },
      { expectedContentHash: 'hash' },
    );
    expect(await executeAction('create_task', { title: 'Ship' }, 'n', s.deps)).toMatchObject({
      inverse: { delete_task_id: 'task' },
    });
    expect(s.tasks.create).toHaveBeenCalledWith(expect.objectContaining({ sourceNoteId: 'n', createdVia: 'ai' }));
    expect(await executeAction('create_note', { title: 'Created', body_md: 'Body' }, 'n', s.deps)).toMatchObject({
      inverse: { trash_note_id: 'created' },
    });
    expect(s.notes.create).toHaveBeenCalledWith(expect.objectContaining({ source: 'ai', filingBy: 'ai' }));
    expect(await executeAction('link_notes', { target_note_id: 'other', reason: 'Related' }, 'n', s.deps)).toEqual({
      inverse: { delete_link_id: 'link' },
    });
  });
  it('review_required_for_replace_and_new_entities_and_locked_fields', async () => {
    const s = actionSetup();
    expect(await executeAction('replace_note', { body_md: 'Replace' }, 'n', s.deps)).toHaveProperty('review');
    expect(await executeAction('set_filing', { project: 'New' }, 'n', s.deps)).toHaveProperty('review');
    s.setNote({ categorySource: 'user' });
    expect(await executeAction('set_filing', { category: 'Work' }, 'n', s.deps)).toHaveProperty('review');
    expect(s.notes.update).not.toHaveBeenCalled();
    expect(s.notes.setFiling).not.toHaveBeenCalled();
    expect(s.projects.create).not.toHaveBeenCalled();
  });
  it('unknown_handle_becomes_review_with_add_to_team', async () => {
    const s = actionSetup();
    expect(await executeAction('create_task', { title: 'Ship', assignee_handle: 'Ada' }, 'n', s.deps)).toEqual({
      review: 'Add Ada to team?',
    });
    expect(s.tasks.create).not.toHaveBeenCalled();
  });
  it('loads and applies persisted proposals then supports rejection', async () => {
    const s = actionSetup();
    const action = await s.aiLog.addAction('r', {
      tool: 'replace_note',
      input: { body_md: 'Replace' },
      inverse: null,
      state: 'proposed',
    });
    await applyProposedAction(action.id, s.deps);
    expect(action.state).toBe('applied');
    expect(s.notes.update).toHaveBeenCalledWith('n', { bodyMd: 'Replace' }, { expectedContentHash: 'hash' });
    const other = await s.aiLog.addAction('r', {
      tool: 'replace_note',
      input: { body_md: 'No' },
      inverse: null,
      state: 'proposed',
    });
    await rejectProposedAction(other.id, s.deps);
    expect(other.state).toBe('rejected');
  });
  it('a replacement proposed against an older version is not applied over newer edits', async () => {
    const s = actionSetup();
    const action = await s.aiLog.addAction('r', {
      tool: 'replace_note',
      input: { body_md: 'Rewritten from the old text' },
      inverse: { reviewReason: 'Review replacement', baseContentHash: 'hash-the-model-saw' },
      state: 'proposed',
    });
    await applyProposedAction(action.id, s.deps);
    expect(s.notes.update).not.toHaveBeenCalled();
    expect(action.state).toBe('proposed');
    expect(action.inverse).toMatchObject({
      baseContentHash: 'hash-the-model-saw',
      reviewReason: 'The note changed since AI proposed this',
    });
  });
  it('undo recipes restore versions and exact filing sources', async () => {
    const s = actionSetup();
    const edit = await executeAction('replace_note', { body_md: 'Replace' }, 'n', s.deps, true);
    const a = await s.aiLog.addAction('r', {
      tool: 'replace_note',
      input: {},
      inverse: edit.inverse,
      state: 'applied',
    });
    expect(await undoAction(a.id, s.deps)).toEqual({ ok: true });
    expect(s.versions.restore).toHaveBeenCalledWith('version', { expectedContentHash: 'hash' });
    const filed = await executeAction('set_filing', { category: 'Work' }, 'n', s.deps);
    const b = await s.aiLog.addAction('r', { tool: 'set_filing', input: {}, inverse: filed.inverse, state: 'applied' });
    expect(await undoAction(b.id, s.deps)).toEqual({ ok: true });
    expect(s.notes.restoreFiling).toHaveBeenCalledWith(
      'n',
      { categoryId: null, categorySource: null, projectId: null, projectSource: null },
      { categoryId: 'c', projectId: null },
    );
  });
  it('undo_fails_gracefully_when_target_changed', async () => {
    const s = actionSetup();
    const created = await executeAction('create_task', { title: 'Ship' }, 'n', s.deps);
    const a = await s.aiLog.addAction('r', {
      tool: 'create_task',
      input: {},
      inverse: created.inverse,
      state: 'applied',
    });
    s.setTask({ updatedAt: 2 });
    expect(await undoAction(a.id, s.deps)).toEqual({
      ok: false,
      reason: "Can't undo: the task was changed after AI created it",
    });
    expect(a.state).toBe('applied');
    expect(s.tasks.remove).not.toHaveBeenCalled();
  });
  it('undo_request deletes created resources in reverse order', async () => {
    const s = actionSetup();
    for (const [tool, inverse] of [
      ['create_task', { delete_task_id: 'task', expectedUpdatedAt: 1, expectedLastActivityAt: 1 }],
      ['create_note', { trash_note_id: 'created', expectedContentHash: 'hash' }],
      ['link_notes', { delete_link_id: 'link' }],
    ] as const)
      await s.aiLog.addAction('r', { tool, input: {}, inverse, state: 'applied' });
    expect(await undoRequest('r', s.deps)).toEqual([
      { actionId: 'a3', ok: true },
      { actionId: 'a2', ok: true },
      { actionId: 'a1', ok: true },
    ]);
    expect(s.links.remove).toHaveBeenCalledWith('link');
    expect(s.notes.trash).toHaveBeenCalledWith('created');
    expect(s.tasks.remove).toHaveBeenCalledWith('task');
  });
  it('stop_keeps_applied_actions', async () => {
    const s = actionSetup();
    const controller = new AbortController();
    s.client.responses = [
      toolReply('append_to_note', { markdown: 'Extra' }),
      reply([{ type: 'text', text: 'Done', citations: null }]),
    ];
    await runNoteActions(
      {
        noteId: 'n',
        prompt: 'Append',
        signal: controller.signal,
        onEvent: (e) => {
          if (e.type === 'action') controller.abort();
        },
      },
      s.deps,
    );
    expect(s.actions[0].state).toBe('applied');
    expect(s.request.status).toBe('cancelled');
    expect(s.versions.restore).not.toHaveBeenCalled();
  });
});
it('does not take ownership of an existing manual link for undo', async () => {
  const s = actionSetup();
  s.deps.repos.graph.build = async () => ({
    nodes: [],
    edges: [{ source: 'note:n', target: 'note:other', kind: 'manual' }],
  });
  await expect(
    executeAction('link_notes', { target_note_id: 'other', reason: 'Related' }, 'n', s.deps),
  ).rejects.toThrow('already linked');
  expect(s.links.addManual).not.toHaveBeenCalled();
});
it('records the inverse before an automatic note mutation', async () => {
  const s = actionSetup();
  const original = s.notes.update;
  s.notes.update = vi.fn<Repos['notes']['update']>(async (...args) => {
    expect(s.actions).toHaveLength(1);
    expect(s.actions[0]).toMatchObject({ state: 'proposed', inverse: { restore_version_id: 'version' } });
    return original(...args);
  });
  s.client.responses = [
    toolReply('append_to_note', { markdown: 'Extra' }),
    reply([{ type: 'text', text: 'Done', citations: null }]),
  ];
  await runNoteActions({ noteId: 'n', prompt: 'Append', onEvent: () => {} }, s.deps);
  expect(s.actions[0]?.state).toBe('applied');
  expect(s.notes.update).toHaveBeenCalledWith(
    'n',
    { bodyMd: note.bodyMd + '\n\nExtra' },
    { expectedContentHash: 'hash' },
  );
});
it('does not mutate when ledger insertion fails', async () => {
  const s = actionSetup();
  s.aiLog.addAction = async () => {
    throw new Error('Ledger unavailable');
  };
  s.client.responses = [
    toolReply('append_to_note', { markdown: 'Extra' }),
    reply([{ type: 'text', text: 'Failed safely', citations: null }]),
  ];
  await runNoteActions({ noteId: 'n', prompt: 'Append', onEvent: () => {} }, s.deps);
  expect(s.notes.update).not.toHaveBeenCalled();
});
it('CAS conflict leaves a reviewable proposal instead of overwriting edits', async () => {
  const s = actionSetup();
  s.notes.update = vi.fn(async () => {
    throw new NoteConflictError('n');
  });
  s.client.responses = [
    toolReply('append_to_note', { markdown: 'Extra' }),
    reply([{ type: 'text', text: 'Review required', citations: null }]),
  ];
  await runNoteActions({ noteId: 'n', prompt: 'Append', onEvent: () => {} }, s.deps);
  expect(s.actions[0]).toMatchObject({
    state: 'proposed',
    inverse: { reviewReason: 'The note changed while AI was working' },
  });
});
it('failed mutations reject their preexisting ledger entry', async () => {
  const s = actionSetup();
  s.notes.update = vi.fn(async () => {
    throw new Error('Disk unavailable');
  });
  s.client.responses = [
    toolReply('append_to_note', { markdown: 'Extra' }),
    reply([{ type: 'text', text: 'Failed', citations: null }]),
  ];
  await runNoteActions({ noteId: 'n', prompt: 'Append', onEvent: () => {} }, s.deps);
  expect(s.actions[0]?.state).toBe('rejected');
});
it('proposal acceptance is idempotent', async () => {
  const s = actionSetup();
  const action = await s.aiLog.addAction('r', {
    tool: 'append_to_note',
    input: { markdown: 'Extra' },
    inverse: null,
    state: 'proposed',
  });
  await applyProposedAction(action.id, s.deps);
  await applyProposedAction(action.id, s.deps);
  expect(s.notes.update).toHaveBeenCalledTimes(1);
});
it('undo passes the post-edit hash to atomic restoration and reports conflicts', async () => {
  const s = actionSetup();
  const action = await s.aiLog.addAction('r', {
    tool: 'append_to_note',
    input: {},
    inverse: { restore_version_id: 'version', expectedContentHash: 'after-ai' },
    state: 'applied',
  });
  s.versions.restore = vi.fn(async () => {
    throw new NoteConflictError('n');
  });
  expect(await undoAction(action.id, s.deps)).toEqual({
    ok: false,
    reason: "Can't undo: the note was changed after AI edited it",
  });
  expect(s.versions.restore).toHaveBeenCalledWith('version', { expectedContentHash: 'after-ai' });
  expect(action.state).toBe('applied');
});
it('concurrent proposal acceptance performs one mutation', async () => {
  const s = actionSetup();
  const action = await s.aiLog.addAction('r', {
    tool: 'append_to_note',
    input: { markdown: 'Extra' },
    inverse: null,
    state: 'proposed',
  });
  await Promise.all([applyProposedAction(action.id, s.deps), applyProposedAction(action.id, s.deps)]);
  expect(s.notes.update).toHaveBeenCalledTimes(1);
});
it('records create intent before writing and persists its returned inverse immediately', async () => {
  const s = actionSetup();
  const create = s.tasks.create;
  s.tasks.create = vi.fn<Repos['tasks']['create']>(async (input) => {
    expect(s.actions[0]).toMatchObject({ tool: 'create_task', state: 'proposed', inverse: null });
    return create(input);
  });
  s.client.responses = [
    toolReply('create_task', { title: 'Ship' }),
    reply([{ type: 'text', text: 'Done', citations: null }]),
  ];
  await runNoteActions({ noteId: 'n', prompt: 'Create a task', onEvent: () => {} }, s.deps);
  expect(s.actions[0]).toMatchObject({ state: 'applied', inverse: { delete_task_id: 'task', expectedUpdatedAt: 1 } });
});
it('undo refuses to trash a created note after it changes', async () => {
  const s = actionSetup();
  const action = await s.aiLog.addAction('r', {
    tool: 'create_note',
    input: {},
    inverse: { trash_note_id: 'created', expectedContentHash: 'hash' },
    state: 'applied',
  });
  s.setNote({ contentHash: 'edited' });
  expect(await undoAction(action.id, s.deps)).toEqual({
    ok: false,
    reason: "Can't undo: the note was changed after AI created it",
  });
  expect(s.notes.trash).not.toHaveBeenCalled();
});
it('link undo succeeds even if removal is already a no-op', async () => {
  const s = actionSetup();
  const action = await s.aiLog.addAction('r', {
    tool: 'link_notes',
    input: {},
    inverse: { delete_link_id: 'already-gone' },
    state: 'applied',
  });
  expect(await undoAction(action.id, s.deps)).toEqual({ ok: true });
  expect(s.links.remove).toHaveBeenCalledWith('already-gone');
});
it('local review and undo need no AI client or API key', async () => {
  const s = actionSetup();
  const local = { repos: s.deps.repos };
  const approved = await s.aiLog.addAction('r', {
    tool: 'append_to_note',
    input: { markdown: 'Extra' },
    inverse: null,
    state: 'proposed',
  });
  await applyProposedAction(approved.id, local);
  expect(approved.state).toBe('applied');
  expect(await undoAction(approved.id, local)).toEqual({ ok: true });
  const rejected = await s.aiLog.addAction('r', {
    tool: 'replace_note',
    input: { body_md: 'No' },
    inverse: null,
    state: 'proposed',
  });
  await rejectProposedAction(rejected.id, local);
  expect(rejected.state).toBe('rejected');
  const linked = await s.aiLog.addAction('r', {
    tool: 'link_notes',
    input: {},
    inverse: { delete_link_id: 'link' },
    state: 'applied',
  });
  expect(await undoRequest('r', local)).toEqual([{ actionId: linked.id, ok: true }]);
  expect(s.client.requests).toHaveLength(0);
});
