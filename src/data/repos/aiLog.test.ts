import { afterEach, beforeEach, expect, test } from 'vitest';
import { makeRepos } from './testkit';
import type { Db } from '../db';
import type { Repos } from './types';
let f: { db: Db; repos: Repos; close(): void };
let now = 100;
beforeEach(async () => {
  now = 100;
  f = await makeRepos({ now: () => now });
  await f.db.execute(`INSERT INTO notes (id,source,content_hash,created_at,updated_at) VALUES ('n','editor','x',0,0)`);
});
afterEach(() => f.close());
test('ai_log_request_actions_roundtrip', async () => {
  const r = await f.repos.aiLog.createRequest({ noteId: 'n', prompt: 'Organize' });
  const a = await f.repos.aiLog.addAction(r.id, {
    tool: 'edit_note',
    input: { body: 'Hello' },
    inverse: { body: 'Old' },
    state: 'proposed',
  });
  expect(await f.repos.aiLog.getRequest(r.id)).toEqual(r);
  expect(await f.repos.aiLog.getAction(a.id)).toEqual(a);
  expect(await f.repos.aiLog.getRequest('missing')).toBeNull();
  expect(await f.repos.aiLog.getAction('missing')).toBeNull();
  expect(a.input).toEqual({ body: 'Hello' });
  expect(a.appliedAt).toBeNull();
  now = 200;
  await f.repos.aiLog.setActionState(a.id, 'applied');
  await f.repos.aiLog.finishRequest(r.id, { status: 'done', responseMd: 'Done' });
  expect(await f.repos.aiLog.requestsForNote('n')).toEqual([
    { ...r, status: 'done', responseMd: 'Done', actions: [{ ...a, state: 'applied', appliedAt: 200 }] },
  ]);
  await f.repos.aiLog.setActionState(a.id, 'undone', null);
  expect((await f.repos.aiLog.actionsForRequest(r.id))[0]).toMatchObject({ state: 'undone', inverse: null });
});
test('usage_since_filters', async () => {
  const usage = { feature: 'ask' as const, model: 'model', inputTokens: 10, outputTokens: 20, cacheReadTokens: 3 };
  await f.repos.aiLog.recordUsage(usage);
  now = 200;
  await f.repos.aiLog.recordUsage({ ...usage, inputTokens: 40 });
  expect(await f.repos.aiLog.usageSince(200)).toEqual([{ ...usage, inputTokens: 40 }]);
  expect(await f.repos.aiLog.usageSince(201)).toEqual([]);
});
