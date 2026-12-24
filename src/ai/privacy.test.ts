import { it, expect, vi } from 'vitest';
import { setup, note, classified } from './testing/fixtures';
import { toolReply, reply } from './testing/fakeClient';
import { runLink } from './link';
import { runClassify } from './classify';
import { runProjectBrief } from './brief';
import type { Repos } from '../data/repos/types';
it('link rechecks subject after candidates load', async () => {
  const { deps, client } = setup([toolReply('relate_notes', { related: [] })]);
  let secret = false;
  deps.repos.notes.get = async () => ({ ...note, aiExcluded: secret });
  deps.repos.notes.getMany = async () => {
    secret = true;
    return [];
  };
  deps.repos.links = { candidatesForAi: async () => [], replaceAi: vi.fn() } as unknown as Repos['links'];
  await runLink('n', deps);
  expect(client.requests).toHaveLength(0);
});
it('link drops candidates that became private during loading', async () => {
  const { deps, client } = setup([toolReply('relate_notes', { related: [] })]);
  let reads = 0;
  deps.repos.notes.getMany = async () => [{ ...note, id: 'secret', bodyMd: 'SECRET', aiExcluded: ++reads > 1 }];
  deps.repos.links = {
    candidatesForAi: async () => [{ id: 'secret', title: 'SECRET', summary: 'SECRET', createdAt: 1 }],
    replaceAi: async () => {},
  } as Pick<Repos['links'], 'candidatesForAi' | 'replaceAi'> as Repos['links'];
  await runLink('n', deps);
  expect(JSON.stringify(client.requests)).not.toContain('SECRET');
});
it('classify does not send a note made private during context loading', async () => {
  const { deps, client } = setup([toolReply('file_note', classified)]);
  let secret = false;
  deps.repos.notes.get = async () => ({ ...note, aiExcluded: secret });
  deps.repos.classification.contextForAi = async () => {
    secret = true;
    return { categories: [], projects: [], people: [], topics: [] };
  };
  await runClassify('n', deps);
  expect(client.requests).toHaveLength(0);
});
it('brief revalidates notes immediately before constructing its request', async () => {
  const { deps, client } = setup([
    reply([
      { type: 'text', text: '## Current state\n## Key decisions\n## Open questions\n## People', citations: null },
    ]),
  ]);
  let reads = 0;
  deps.repos.notes.getMany = async () => [
    { ...note, id: 'secret', projectId: 'p', title: 'SECRET', aiExcluded: ++reads > 1 },
  ];
  deps.repos.projects = {
    overviewForAi: async () => ({
      project: { name: 'P', description: '', aliases: [] },
      timeline: [{ noteId: 'secret' }],
      noteCount: 1,
    }),
    setBrief: async () => {},
  } as unknown as Repos['projects'];
  await runProjectBrief('p', deps);
  expect(JSON.stringify(client.requests)).not.toContain('SECRET');
});
