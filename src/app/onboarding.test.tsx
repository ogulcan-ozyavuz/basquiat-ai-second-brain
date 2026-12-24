// @vitest-environment jsdom
import { it, expect, afterEach } from 'vitest';
import { makeRepos } from '../data/repos/testkit';
import { initializeShell } from './bootstrap';
import { createQueryClient } from '../data/query';
import type { Platform } from '../platform/types';
afterEach(() => history.replaceState(null, '', '/'));
it('explicit onboarding query forces the gate in document and hash URLs', async () => {
  const fixture = await makeRepos();
  await fixture.repos.settings.set('onboarding.done', true);
  const platform = {
    kind: 'web',
    windowLabel: 'main',
    db: fixture.db,
    events: { emit: async () => {}, listen: async () => () => {} },
  } as unknown as Platform;
  for (const url of ['/#/notes?onboarding=1', '/?onboarding=1#/notes']) {
    history.replaceState(null, '', url);
    const services = await initializeShell(platform, createQueryClient(), async () => {});
    expect(services.onboarding).toBe(false);
    services.dispose();
  }
  history.replaceState(null, '', '/#/notes');
  const services = await initializeShell(platform, createQueryClient(), async () => {});
  expect(services.onboarding).toBe(true);
  services.dispose();
  fixture.close();
});
