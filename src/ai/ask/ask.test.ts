import { it, expect, vi } from 'vitest';
import type { Repos } from '../../data/repos/types';
import type { Citation, NoteDetail, PersonRef } from '../../data/types';
import { setup, note } from '../testing/fixtures';
import { createReadTools } from './tools';
import { runAsk } from './run';
import { toolReply, reply } from '../testing/fakeClient';
const ada: PersonRef = { id: 'ada', name: 'Ada', handle: 'ada', color: 'violet' };
it('scope_filter_enforced_in_tools and private notes excluded independently', async () => {
  const { deps } = setup();
  const permitted = { ...note, id: 'yes', people: [{ ...ada, linkSource: 'mention' as const }] };
  const unlinked = { ...note, id: 'no' };
  const secret = { ...permitted, id: 'secret', aiExcluded: true };
  deps.repos.notes = { getMany: async () => [permitted, unlinked, secret] } as Pick<
    Repos['notes'],
    'getMany'
  > as Repos['notes'];
  const search: Pick<Repos['search'], 'notes'> = {
    notes: vi.fn(
      async () =>
        [{ noteId: 'yes' }, { noteId: 'no' }, { noteId: 'secret' }] as Awaited<ReturnType<Repos['search']['notes']>>,
    ),
  };
  deps.repos.search = search as Repos['search'];
  const citations: Citation[] = [];
  const tools = await createReadTools(deps, { kind: 'person', id: 'ada' }, citations);
  expect(await tools.search_notes.execute({ query: 'work' })).toEqual([expect.objectContaining({ id: 'yes' })]);
  expect(search.notes).toHaveBeenCalledWith('work', { limit: 20, filter: { personId: 'ada' }, forAi: true });
  expect(await tools.get_notes.execute({ ids: ['yes', 'no', 'secret'] })).toEqual([
    expect.objectContaining({ id: 'yes' }),
  ]);
  expect(citations).toEqual([{ kind: 'note', id: 'yes' }]);
});
it('note neighborhood uses only depth two and excludes unrelated notes', async () => {
  const { deps } = setup();
  const notes: NoteDetail[] = ['n', 'neighbor', 'far'].map((id) => ({ ...note, id }));
  deps.repos.notes.getMany = async () => notes;
  deps.repos.graph = {
    build: async () => ({
      nodes: [],
      edges: [
        { source: 'note:n', target: 'project:p', kind: 'project' },
        { source: 'note:neighbor', target: 'project:p', kind: 'project' },
        { source: 'note:neighbor', target: 'note:far', kind: 'manual' },
      ],
    }),
  };
  const tools = await createReadTools(deps, { kind: 'note', id: 'n' }, []);
  expect(await tools.get_notes.execute({ ids: ['n', 'neighbor', 'far'] })).toEqual([
    expect.objectContaining({ id: 'n' }),
    expect.objectContaining({ id: 'neighbor' }),
  ]);
});
it('does not resend tool content when a returned note becomes private', async () => {
  const { deps, client } = setup([
    toolReply('get_notes', { ids: ['n'] }),
    reply([{ type: 'text', text: 'Secret answer', citations: null }]),
  ]);
  let privateNow = false;
  deps.repos.notes.get = async () => ({ ...note, aiExcluded: privateNow });
  deps.repos.notes.getMany = async () => {
    privateNow = true;
    return [{ ...note, bodyMd: 'SECRET' }];
  };
  deps.repos.chat = {
    messages: async () => [],
    addMessage: async (threadId, msg) => ({
      id: 'm',
      threadId,
      ...msg,
      citations: msg.citations ?? [],
      toolTrace: null,
      createdAt: 1,
    }),
  } as Pick<Repos['chat'], 'messages' | 'addMessage'> as Repos['chat'];
  await expect(
    runAsk({ threadId: 't', scope: { kind: 'all' }, question: 'Find', onEvent: () => {} }, deps),
  ).rejects.toThrow('unavailable');
  expect(client.requests).toHaveLength(1);
});
it('project overview exposes a valid brief but never scopes unrelated notes into its timeline', async () => {
  const { deps } = setup();
  deps.repos.projects = {
    get: async () => ({ id: 'p' }),
    overviewForAi: async () => ({
      project: { id: 'p', briefMd: 'Project context', briefNoteCount: 1 },
      timeline: [{ noteId: 'n' }],
      noteCount: 1,
    }),
  } as unknown as Repos['projects'];
  deps.repos.notes.getMany = async () => [{ ...note, projectId: 'p' }];
  const tools = await createReadTools(deps, { kind: 'project', id: 'p' }, []);
  expect(await tools.project_overview.execute({ project: 'p' })).toMatchObject({
    brief_md: 'Project context',
    note_count: 1,
    timeline: [{ note_id: 'n' }],
  });
});
it('older conversation has an extractive summary instead of silently discarding it', async () => {
  const { deps, client } = setup([reply([{ type: 'text', text: 'Answer', citations: null }])]);
  const messages = Array.from({ length: 11 }, (_, i) => ({
    id: String(i),
    threadId: 't',
    role: 'user' as const,
    contentMd: i === 0 ? 'We decided to launch in May.' : 'Recent question',
    citations: [],
    toolTrace: null,
    createdAt: i,
  }));
  deps.repos.chat = {
    messages: async () => messages,
    addMessage: async (threadId, msg) => ({
      id: 'm',
      threadId,
      ...msg,
      citations: msg.citations ?? [],
      toolTrace: null,
      createdAt: 1,
    }),
  } as Pick<Repos['chat'], 'messages' | 'addMessage'> as Repos['chat'];
  await runAsk({ threadId: 't', scope: { kind: 'all' }, question: 'When?', onEvent: () => {} }, deps);
  expect(JSON.stringify(client.requests[0].params.system)).toContain('launch in May');
});
it('scoped entity listing does not reveal unrelated project names', async () => {
  const { deps } = setup();
  deps.repos.notes.list = async () => [{ ...note, projectId: 'p', people: [ada], snippet: 'Note' }];
  deps.repos.notes.getMany = async () => [{ ...note, projectId: 'p', people: [{ ...ada, linkSource: 'mention' }] }];
  deps.repos.projects = {
    list: async () =>
      [
        { id: 'p', name: 'Allowed' },
        { id: 'other', name: 'Unrelated' },
      ] as Awaited<ReturnType<Repos['projects']['list']>>,
  } as Pick<Repos['projects'], 'list'> as Repos['projects'];
  const tools = await createReadTools(deps, { kind: 'person', id: 'ada' }, []);
  expect(await tools.list_entities.execute({ kind: 'projects' })).toEqual([{ id: 'p', name: 'Allowed' }]);
});
it('get_notes respects the body budget including its truncation marker', async () => {
  const { deps } = setup();
  deps.repos.notes.getMany = async () => [{ ...note, bodyMd: 'x'.repeat(50000) }];
  const tools = await createReadTools(deps, { kind: 'all' }, []);
  const result = (await tools.get_notes.execute({ ids: ['n'] })) as Array<{ body: string }>;
  expect(result[0].body.length).toBeLessThanOrEqual(6000);
  expect(result[0].body).toContain('[truncated]');
});
it('task results include latest update and are independently filtered for private source notes', async () => {
  const { deps } = setup();
  deps.repos.notes.get = async (id) => ({ ...note, id, aiExcluded: id === 'secret' });
  deps.repos.tasks = {
    queryForAi: async () => [
      {
        id: 't',
        title: 'Ship',
        status: 'todo',
        assigneeId: null,
        projectId: null,
        sourceNoteId: 'n',
        deletedAt: null,
        assignee: null,
        dueDate: null,
        projectName: null,
        lastActivityAt: 3,
      },
      { id: 'hidden', sourceNoteId: 'secret', deletedAt: null, assigneeId: null, projectId: null },
    ],
  } as unknown as Repos['tasks'];
  deps.repos.taskUpdates = {
    list: async () => [{ id: 'u', taskId: 't', kind: 'comment', body: 'Waiting for approval', createdAt: 3 }],
  } as Pick<Repos['taskUpdates'], 'list'> as Repos['taskUpdates'];
  const citations: Citation[] = [];
  const tools = await createReadTools(deps, { kind: 'all' }, citations);
  expect(await tools.list_tasks.execute({ assignee: 'me' })).toEqual([
    expect.objectContaining({ id: 't', last_update: { kind: 'comment', body_md: 'Waiting for approval', at: 3 } }),
  ]);
  expect(citations).toEqual([{ kind: 'task', id: 't' }]);
});
