import { it, expect, vi } from 'vitest';
import type { Repos } from '../data/repos/types';
import { FakeClient, reply, toolReply } from './testing/fakeClient';
import { agentLoop } from './agentLoop';
import { createJobQueue } from './queue';
import { AiAuthError } from './types';
import { z } from 'zod';
import { setup, note } from './testing/fixtures';
import { runNoteActions } from './actions/run';
import { runAsk } from './ask/run';
it('max_8_tool_rounds and invalid input returns tool error', async () => {
  const client = new FakeClient([
    ...Array.from({ length: 8 }, () => toolReply('test', { n: 'bad' })),
    reply([{ type: 'text', text: 'Done', citations: null }]),
  ]);
  const execute = vi.fn();
  const result = await agentLoop({
    client,
    model: 'smart',
    feature: 'ask',
    system: [],
    messages: [{ role: 'user', content: 'Do' }],
    tools: { test: { schema: z.object({ n: z.number() }), description: 'Test', execute } },
    onText: () => {},
  });
  expect(result).toBe('Done');
  expect(client.requests).toHaveLength(9);
  expect(execute).not.toHaveBeenCalled();
  expect(client.requests[8].params.tool_choice).toEqual({ type: 'none' });
  expect(JSON.stringify(client.requests[1].params.messages)).toContain('is_error');
});
it('queue recovers on start and auth pauses whole queue', async () => {
  vi.useFakeTimers();
  const { deps } = setup([new AiAuthError()]);
  let claimed = false;
  const jobs: Pick<Repos['jobs'], 'recoverStuck' | 'claimNext' | 'fail' | 'complete'> = {
    recoverStuck: vi.fn(async () => 0),
    claimNext: vi.fn<Repos['jobs']['claimNext']>(async () =>
      claimed
        ? null
        : ((claimed = true),
          {
            id: 'j',
            kind: 'classify',
            targetId: 'n',
            status: 'running',
            attempts: 1,
            runAfter: 0,
            lastError: null,
            createdAt: 0,
            updatedAt: 0,
          }),
    ),
    fail: vi.fn(async () => {}),
    complete: vi.fn(async () => {}),
  };
  deps.repos.jobs = jobs as Repos['jobs'];
  const onAuthError = vi.fn();
  const q = createJobQueue({ ...deps, isOnline: () => true, onAuthError });
  q.start();
  await vi.advanceTimersByTimeAsync(1);
  expect(jobs.recoverStuck).toHaveBeenCalledWith(-119000);
  expect(onAuthError).toHaveBeenCalledOnce();
  q.stop();
  vi.useRealTimers();
});
it('private_note_rejected before any actions request', async () => {
  const { deps, notes, client } = setup();
  vi.mocked(notes.get).mockResolvedValue({ ...note, aiExcluded: true });
  await expect(runNoteActions({ noteId: 'n', prompt: 'Do', onEvent: () => {} }, deps)).rejects.toThrow();
  expect(client.requests).toHaveLength(0);
});
it('ask sends last ten messages and language instruction, drops unknown citations', async () => {
  const { deps, client } = setup([reply([{ type: 'text', text: 'Unknown [[cite:note:evil]]', citations: null }])]);
  const messages = Array.from({ length: 12 }, (_, i) => ({
    id: String(i),
    threadId: 't',
    role: i % 2 ? ('assistant' as const) : ('user' as const),
    contentMd: 'message ' + i,
    citations: [],
    toolTrace: null,
    createdAt: i,
  }));
  const chat: Pick<Repos['chat'], 'messages' | 'addMessage'> = {
    messages: async () => messages,
    addMessage: async (threadId, msg) => ({
      id: 'new',
      threadId,
      ...msg,
      citations: msg.citations ?? [],
      toolTrace: msg.toolTrace ?? null,
      createdAt: 1,
    }),
  };
  deps.repos.chat = chat as Repos['chat'];
  const result = await runAsk({ threadId: 't', scope: { kind: 'all' }, question: 'Question', onEvent: () => {} }, deps);
  expect(result.citations).toEqual([]);
  expect(result.contentMd).toBe('Unknown ');
  expect(client.requests[0].params.messages).toHaveLength(11);
  expect(JSON.stringify(client.requests[0].params.system)).toContain("question's language");
});
