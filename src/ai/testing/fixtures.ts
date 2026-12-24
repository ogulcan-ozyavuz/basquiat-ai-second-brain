import { vi } from 'vitest';
import type { Repos } from '../../data/repos/types';
import type { NoteDetail } from '../../data/types';
import type { AiDeps } from '../deps';
import { FakeClient } from './fakeClient';
export const note: NoteDetail = {
  id: 'n',
  title: 'Title',
  titleSource: 'ai',
  bodyMd: 'A sufficiently long note.',
  source: 'editor',
  sourceDetail: null,
  categoryId: null,
  categorySource: null,
  aiCategoryId: null,
  projectId: null,
  projectSource: null,
  aiProjectId: null,
  pinned: false,
  aiExcluded: false,
  contentHash: 'hash',
  aiStatus: 'queued',
  aiHash: null,
  aiSummary: null,
  aiKeyPoints: [],
  aiInsight: null,
  aiLanguage: null,
  aiError: null,
  aiUpdatedAt: null,
  createdAt: 1,
  updatedAt: 1,
  deletedAt: null,
  people: [],
  topics: [],
};
export const classified = {
  title: 'Filed',
  language: 'en',
  category: { existing_id: 'c', confidence: 1 },
  project: null,
  people: [],
  topics: ['work'],
  summary: 'Summary',
  key_points: [],
  action_items: [],
};
export function setup(responses: ConstructorParameters<typeof FakeClient>[0] = []) {
  const client = new FakeClient(responses);
  const notes: Pick<Repos['notes'], 'get' | 'getMany' | 'setAiState'> = {
    get: vi.fn(async () => ({ ...note })),
    getMany: vi.fn(async (ids: string[]) => ids.map((id) => ({ ...note, id }))),
    setAiState: vi.fn(async () => {}),
  };
  const classification: Pick<Repos['classification'], 'contextForAi' | 'apply'> = {
    contextForAi: vi.fn(async () => ({
      categories: [{ id: 'c', name: 'Work', description: '' }],
      projects: [],
      people: [],
      topics: [],
    })),
    apply: vi.fn(async () => ({ createdCategory: null, createdProject: null, projectNeedsBrief: null })),
  };
  const repos = { notes, classification, jobs: { enqueue: vi.fn(async () => {}) } } as unknown as Repos;
  const deps: AiDeps = {
    client,
    repos,
    models: { fast: 'fast', smart: 'smart' },
    now: () => 1000,
    today: () => '2026-12-24',
    timeZone: 'Europe/Istanbul',
  };
  return { deps, client, notes, classification };
}
