import { afterEach, beforeEach, expect, test } from 'vitest';
import { makeRepos } from './testkit';
import type { Db } from '../db';
import type { Repos } from './types';
import type { DbChange } from '../types';
let f: { db: Db; repos: Repos; emitted: DbChange[]; close(): void };
let now = 100;
beforeEach(async () => {
  now = 100;
  f = await makeRepos({ now: () => now });
});
afterEach(() => f.close());
test('jobs_enqueue_idempotent', async () => {
  await Promise.all([f.repos.jobs.enqueue('classify', 'n'), f.repos.jobs.enqueue('classify', 'n')]);
  expect(await f.repos.jobs.counts()).toEqual({ queued: 1, running: 0, failed: 0 });
  expect(f.emitted).toHaveLength(1);
  const j = await f.repos.jobs.claimNext(now);
  await f.repos.jobs.enqueue('classify', 'n');
  await f.repos.jobs.complete(j!.id);
  await f.repos.jobs.enqueue('classify', 'n');
  expect(await f.repos.jobs.counts()).toEqual({ queued: 1, running: 0, failed: 0 });
});
test('claim_next_priority_and_attempts with concurrent claimers', async () => {
  await f.repos.jobs.enqueue('project_brief', 'p');
  await f.repos.jobs.enqueue('link', 'n');
  await f.repos.jobs.enqueue('classify', 'n');
  await f.repos.jobs.enqueue('classify', 'future', 1000);
  const jobs = await Promise.all([
    f.repos.jobs.claimNext(now),
    f.repos.jobs.claimNext(now),
    f.repos.jobs.claimNext(now),
  ]);
  expect(jobs.map((j) => j?.kind)).toEqual(['classify', 'link', 'project_brief']);
  expect(new Set(jobs.map((j) => j?.id)).size).toBe(3);
  expect(jobs.every((j) => j?.status === 'running' && j.attempts === 1)).toBe(true);
  expect(await f.repos.jobs.claimNext(now)).toBeNull();
});
test('fail_with_retry_requeues and terminal failure counts', async () => {
  await f.repos.jobs.enqueue('link', 'n');
  const job = (await f.repos.jobs.claimNext(now))!;
  await f.repos.jobs.fail(job.id, 'offline', 200);
  expect(await f.repos.jobs.claimNext(199)).toBeNull();
  const retry = (await f.repos.jobs.claimNext(200))!;
  expect(retry).toMatchObject({ id: job.id, attempts: 2, lastError: 'offline' });
  await f.repos.jobs.fail(job.id, 'bad', null);
  expect(await f.repos.jobs.counts()).toEqual({ queued: 0, running: 0, failed: 1 });
});
test('recover_stuck and cancel_for_target', async () => {
  await f.repos.jobs.enqueue('link', 'n');
  await f.repos.jobs.claimNext(now);
  expect(await f.repos.jobs.recoverStuck(100)).toBe(0);
  expect(await f.repos.jobs.recoverStuck(101)).toBe(1);
  await f.repos.jobs.enqueue('classify', 'n');
  await f.repos.jobs.enqueue('link', 'other');
  await f.repos.jobs.cancelForTarget('n');
  expect(await f.repos.jobs.counts()).toEqual({ queued: 1, running: 0, failed: 0 });
});
