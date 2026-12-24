import { afterEach, expect, it } from 'vitest';
import { z } from 'zod';
import { makeRepos, type RepoFixture } from '../data/repos/testkit';
import { seedDemoData } from '../dev/seed';
import { FakeClient, reply, toolReply } from './testing/fakeClient';
import type { AiDeps } from './deps';
import { runClassify } from './classify';
import { runAsk } from './ask/run';
import { runNoteActions } from './actions/run';
import { undoAction } from './actions/undo';
let fixture: RepoFixture;
const taskInverse = z.object({ delete_task_id: z.string() });
afterEach(() => fixture?.close());
async function setup() {
  fixture = await makeRepos();
  await seedDemoData(fixture.db);
  const client = new FakeClient();
  const deps: AiDeps = {
    client,
    repos: fixture.repos,
    models: { fast: 'fake', smart: 'fake' },
    now: Date.now,
    today: () => '2026-12-24',
    timeZone: 'Europe/Istanbul',
  };
  return { ...fixture, client, deps };
}
it('capture_to_classified_note_end_to_end', async () => {
  const { repos, client, deps } = await setup();
  const category = (await repos.categories.list())[0]!;
  const note = await repos.notes.create({
    bodyMd: 'Launch pricing should be simple and clear.',
    source: 'capture',
    enqueueClassify: true,
  });
  client.responses = [
    toolReply('file_note', {
      title: 'Launch pricing',
      language: 'en',
      category: { existing_id: category.id, confidence: 1 },
      project: null,
      people: [],
      topics: ['pricing'],
      summary: 'Keep launch pricing clear.',
      key_points: ['Simple pricing'],
      insight: null,
      action_items: [],
    }),
  ];
  const job = await repos.jobs.claimNext(Date.now());
  expect(job?.targetId).toBe(note.id);
  await runClassify(note.id, deps);
  await repos.jobs.complete(job!.id);
  expect(await repos.notes.get(note.id)).toMatchObject({
    title: 'Launch pricing',
    categoryId: category.id,
    aiStatus: 'done',
    aiSummary: 'Keep launch pricing clear.',
  });
});
it('ask_with_seed_cites_pricing_note', async () => {
  const { repos, client, deps } = await setup();
  const pricing = (await repos.notes.findByTitlePrefix('Nuvio pricing sync'))[0]!;
  client.responses = [
    toolReply('search_notes', { query: 'Nuvio pricing', limit: 20 }),
    toolReply('get_notes', { ids: [pricing.id] }),
    reply([
      {
        type: 'text',
        text: `Nuvio Pro is $19/month with a 14-day trial. [[cite:note:${pricing.id}]] [[cite:note:unknown]]`,
        citations: null,
      },
    ]),
  ];
  const thread = await repos.chat.createThread({ kind: 'all' }, 'Pricing');
  const message = await runAsk(
    { threadId: thread.id, scope: thread.scope, question: 'What did we decide about Nuvio pricing?', onEvent() {} },
    deps,
  );
  expect(message.citations).toEqual([{ kind: 'note', id: pricing.id }]);
  expect(message.contentMd).toContain('[1]');
  expect(message.contentMd).not.toContain('unknown');
  expect(await repos.chat.messages(thread.id)).toHaveLength(2);
});
it('note_actions_extract_tasks_routes_team_and_mine', async () => {
  const { repos, client, deps } = await setup();
  const note = (await repos.notes.findByTitlePrefix('Nuvio pricing sync'))[0]!;
  client.responses = [
    toolReply('create_task', { title: 'Design pricing page', assignee_handle: 'mert' }),
    toolReply('create_task', { title: 'Review launch plan' }),
    reply([{ type: 'text', text: 'Created both tasks.', citations: null }]),
  ];
  const { requestId } = await runNoteActions(
    { noteId: note.id, prompt: 'Extract tasks and assign design to @mert', onEvent() {} },
    deps,
  );
  const actions = await repos.aiLog.actionsForRequest(requestId);
  expect(actions).toHaveLength(2);
  expect(actions.every((action) => action.state === 'applied')).toBe(true);
  const tasks = await Promise.all(
    actions.map((action) => repos.tasks.get(taskInverse.parse(action.inverse).delete_task_id)),
  );
  expect(tasks.find((task) => task?.title === 'Design pricing page')?.assignee?.handle).toBe('mert');
  expect(tasks.find((task) => task?.title === 'Review launch plan')?.assigneeId).toBeNull();
});
it('undo_created_task', async () => {
  const { repos, client, deps } = await setup();
  const note = (await repos.notes.findByTitlePrefix('Nuvio pricing sync'))[0]!;
  client.responses = [
    toolReply('create_task', { title: 'Undo this task' }),
    reply([{ type: 'text', text: 'Created.', citations: null }]),
  ];
  const { requestId } = await runNoteActions({ noteId: note.id, prompt: 'Create task', onEvent() {} }, deps);
  const action = (await repos.aiLog.actionsForRequest(requestId))[0]!;
  expect(await undoAction(action.id, deps)).toEqual({ ok: true });
  expect(await repos.aiLog.getAction(action.id)).toMatchObject({ state: 'undone' });
  const task = await repos.tasks.get(taskInverse.parse(action.inverse).delete_task_id);
  expect(task === null || task.deletedAt !== null).toBe(true);
});
