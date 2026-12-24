/// <reference lib="es2024.promise" />
import Anthropic from '@anthropic-ai/sdk';
import { afterEach, it, expect, vi } from 'vitest';
import type { Repos } from '../data/repos/types';
import type { AiJob } from '../data/types';
import { createJobQueue } from './queue';
import { setup, classified } from './testing/fixtures';
import { toolReply } from './testing/fakeClient';
afterEach(() => vi.useRealTimers());
function queueSetup(responses: Parameters<typeof setup>[0]) {
  vi.useFakeTimers();
  vi.setSystemTime(0);
  const s = setup(responses);
  s.deps.now = () => Date.now();
  let job: AiJob = {
    id: 'j',
    kind: 'classify',
    targetId: 'n',
    status: 'queued',
    attempts: 0,
    runAfter: 0,
    lastError: null,
    createdAt: 0,
    updatedAt: 0,
  };
  const jobs: Pick<Repos['jobs'], 'claimNext' | 'complete' | 'fail' | 'recoverStuck'> = {
    claimNext: vi.fn(async (now: number) => {
      if (job.status !== 'queued' || job.runAfter > now) return null;
      job = { ...job, status: 'running', attempts: job.attempts + 1 };
      return { ...job };
    }),
    complete: vi.fn(async () => {
      job.status = 'done';
    }),
    fail: vi.fn(async (_id, error, retryAt) => {
      job.status = retryAt === null ? 'failed' : 'queued';
      job.runAfter = retryAt ?? 0;
      job.lastError = error;
    }),
    recoverStuck: vi.fn(async () => 0),
  };
  s.deps.repos.jobs = jobs as Repos['jobs'];
  let online = true;
  const states: unknown[] = [];
  const q = createJobQueue({
    ...s.deps,
    isOnline: () => online,
    onAuthError: vi.fn(),
    onStateChange: (s) => states.push(s),
  });
  return {
    ...s,
    q,
    jobs,
    states,
    online: (value: boolean) => {
      online = value;
    },
    job: () => job,
  };
}
it('backoff_5s_times_2_pow_attempts_max_5', async () => {
  const s = queueSetup(Array.from({ length: 5 }, () => new Anthropic.APIConnectionError({ message: 'network' })));
  s.q.start();
  await vi.advanceTimersByTimeAsync(0);
  expect(s.jobs.fail).toHaveBeenLastCalledWith('j', 'network', 10000);
  await vi.advanceTimersByTimeAsync(10000);
  expect(s.jobs.fail).toHaveBeenLastCalledWith('j', 'network', 30000);
  await vi.advanceTimersByTimeAsync(20000);
  expect(s.jobs.fail).toHaveBeenLastCalledWith('j', 'network', 70000);
  await vi.advanceTimersByTimeAsync(40000);
  expect(s.jobs.fail).toHaveBeenLastCalledWith('j', 'network', 150000);
  await vi.advanceTimersByTimeAsync(80000);
  expect(s.jobs.fail).toHaveBeenLastCalledWith('j', 'network', null);
  expect(s.client.requests).toHaveLength(5);
  s.q.stop();
});
it('respects_retry_after_on_429', async () => {
  const error = Object.assign(new Error('rate'), { status: 429, headers: new Headers({ 'retry-after': '17' }) });
  const s = queueSetup([error, toolReply('file_note', classified)]);
  s.q.start();
  await vi.advanceTimersByTimeAsync(0);
  expect(s.jobs.fail).toHaveBeenCalledWith('j', 'rate', 17000);
  await vi.advanceTimersByTimeAsync(16999);
  expect(s.client.requests).toHaveLength(1);
  await vi.advanceTimersByTimeAsync(1);
  expect(s.job().status).toBe('done');
  s.q.stop();
});
it('offline_pauses_and_online_resumes', async () => {
  const s = queueSetup([toolReply('file_note', classified)]);
  s.online(false);
  s.q.start();
  await vi.advanceTimersByTimeAsync(0);
  expect(s.client.requests).toHaveLength(0);
  expect(s.states).toContainEqual({ paused: true, reason: 'offline' });
  s.online(true);
  s.q.wake();
  await vi.advanceTimersByTimeAsync(0);
  expect(s.job().status).toBe('done');
  expect(s.states).toContainEqual({ paused: false, reason: null });
  s.q.stop();
});
it('fetch TypeError pauses and resumes on wake without losing the job', async () => {
  const s = queueSetup([new TypeError('Failed to fetch'), toolReply('file_note', classified)]);
  s.q.start();
  await vi.advanceTimersByTimeAsync(0);
  expect(s.states).toContainEqual({ paused: true, reason: 'offline' });
  expect(s.job().status).toBe('queued');
  s.q.wake();
  await vi.advanceTimersByTimeAsync(0);
  expect(s.job().status).toBe('done');
  s.q.stop();
});
it('claims ordered jobs without exceeding concurrency two', async () => {
  const s = queueSetup([]);
  let active = 0,
    max = 0;
  const releases: Array<() => void> = [];
  const order: string[] = [];
  s.deps.client.create = async (_params, opts) => {
    active++;
    max = Math.max(max, active);
    order.push(opts.feature);
    const { promise, resolve } = Promise.withResolvers<void>();
    releases.push(resolve);
    await promise;
    active--;
    return toolReply('file_note', classified);
  };
  const jobs: AiJob[] = ['a', 'b', 'c'].map((id) => ({
    id,
    kind: 'classify',
    targetId: id,
    status: 'running',
    attempts: 1,
    runAfter: 0,
    lastError: null,
    createdAt: 0,
    updatedAt: 0,
  }));
  s.jobs.claimNext = async () => jobs.shift() ?? null;
  s.q.start();
  await vi.advanceTimersByTimeAsync(0);
  expect(order).toEqual(['classify', 'classify']);
  expect(max).toBe(2);
  releases.shift()!();
  await vi.advanceTimersByTimeAsync(0);
  expect(order).toHaveLength(3);
  expect(max).toBe(2);
  for (const release of releases) release();
  await vi.advanceTimersByTimeAsync(0);
  s.q.stop();
});
it('does not retry invalid model output as a network failure', async () => {
  const s = queueSetup([toolReply('file_note', {}), toolReply('file_note', {})]);
  s.q.start();
  await vi.advanceTimersByTimeAsync(0);
  expect(s.job().status).toBe('failed');
  expect(s.client.requests).toHaveLength(2);
  s.q.stop();
});
it('priority_order dispatches classify, link, then project_brief from ordered claims', async () => {
  const s = queueSetup([]);
  const jobs: AiJob[] = (['classify', 'link', 'project_brief'] as const).map((kind, index) => ({
    id: String(index),
    kind,
    targetId: 'n',
    status: 'running',
    attempts: 1,
    runAfter: 0,
    lastError: null,
    createdAt: index,
    updatedAt: 0,
  }));
  s.jobs.claimNext = async () => jobs.shift() ?? null;
  s.deps.repos.links = { candidatesForAi: async () => [], replaceAi: async () => {} } as Pick<
    Repos['links'],
    'candidatesForAi' | 'replaceAi'
  > as Repos['links'];
  s.deps.repos.projects = {
    overviewForAi: async () => ({ project: { name: 'P', description: '', aliases: [] }, timeline: [], noteCount: 0 }),
    setBrief: async () => {},
  } as unknown as Repos['projects'];
  const features: string[] = [];
  s.deps.client.create = async (_params, options) => {
    features.push(options.feature);
    return options.feature === 'classify'
      ? toolReply('file_note', classified)
      : options.feature === 'link'
        ? toolReply('relate_notes', { related: [] })
        : {
            ...toolReply('unused', {}),
            content: [
              {
                type: 'text',
                text: '## Current state\n## Key decisions\n## Open questions\n## People',
                citations: null,
              },
            ],
          };
  };
  s.q.start();
  await vi.advanceTimersByTimeAsync(0);
  expect(features).toEqual(['classify', 'link', 'project_brief']);
  expect(s.jobs.complete).toHaveBeenCalledTimes(3);
  s.q.stop();
});
