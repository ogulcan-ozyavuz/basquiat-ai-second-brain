import { afterEach, expect, it, vi } from 'vitest';
import { makeRepos, type RepoFixture } from '../../data/repos/testkit';
import { startAiRuntime, type AiRuntime } from '../../ai/runtime';
import type { Platform } from '../../platform/types';
import type { DbChange } from '../../data/types';
import { FakeClient } from '../../ai/testing/fakeClient';
import { AiAuthError } from '../../ai/types';
const clients = vi.hoisted(() => ({ current: null as unknown }));
vi.mock('../../ai/client', () => ({ createAnthropicClient: () => clients.current }));
let fixture: RepoFixture, runtime: AiRuntime;
afterEach(() => {
  runtime?.stop();
  fixture?.close();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});
async function setup(key: string | null = null) {
  fixture = await makeRepos();
  clients.current = new FakeClient();
  let listener: (change: DbChange) => void = () => {};
  const platform = {
    keychain: { getApiKey: async () => key },
    events: {
      listen: async (_name: string, handler: (change: DbChange) => void) => {
        listener = handler;
        return () => {};
      },
    },
  } as unknown as Platform;
  vi.stubGlobal('navigator', { onLine: true });
  runtime = startAiRuntime({ repos: fixture.repos, platform });
  await runtime.reload();
  return { platform, change: (event: DbChange) => listener(event) };
}
it('runtime loads key and exposes deps and reacts to authentication errors', async () => {
  const { platform } = await setup();
  expect(runtime.availability()).toBe('no_key');
  expect(runtime.deps()).toBeNull();
  platform.keychain.getApiKey = async () => 'key';
  await runtime.reload();
  expect(runtime.availability()).toBe('ready');
  const client = clients.current as FakeClient;
  client.responses = [new AiAuthError()];
  await expect(
    runtime
      .deps()!
      .client.create({ model: 'fake', max_tokens: 1, messages: [{ role: 'user', content: 'hi' }] }, { feature: 'ask' }),
  ).rejects.toThrow(AiAuthError);
  expect(runtime.availability()).toBe('auth_error');
});
it('runtime enqueues idle changed notes and respects auto-organize', async () => {
  const { change } = await setup();
  vi.useFakeTimers();
  const note = await fixture.repos.notes.create({
    bodyMd: 'A changed editor note',
    source: 'editor',
    enqueueClassify: false,
  });
  change({ tables: ['notes'], ids: [note.id] });
  await vi.advanceTimersByTimeAsync(30001);
  expect((await fixture.repos.jobs.counts()).queued).toBe(1);
  await fixture.repos.jobs.cancelForTarget(note.id);
  await fixture.repos.settings.set('ai.autoOrganize', false);
  await fixture.repos.notes.update(note.id, { bodyMd: 'A newly changed editor note' });
  change({ tables: ['notes'], ids: [note.id] });
  await vi.advanceTimersByTimeAsync(30001);
  expect((await fixture.repos.jobs.counts()).queued).toBe(0);
});
