import { afterEach, beforeEach, expect, test } from 'vitest';
import type { ClassificationInput, Note } from '../types';
import { makeRepos, type RepoFixture } from './testkit';
let f: RepoFixture;
beforeEach(async () => {
  f = await makeRepos();
});
afterEach(() => f.close());
const note = (bodyMd = 'A long discussion about our project') =>
  f.repos.notes.create({ bodyMd, source: 'editor', enqueueClassify: false });
const input = (n: Note): ClassificationInput => ({
  title: 'AI title',
  language: 'en',
  category: { existingId: null, newName: 'Work', confidence: 0.9 },
  project: null,
  people: [{ existingId: null, name: 'Ayşe Kaya' }],
  topics: ['planning'],
  summary: 'Summary',
  keyPoints: ['Point'],
  insight: null,
  actionItems: [{ title: 'Follow up', assigneeName: null, dueDate: null }],
  classifiedHash: n.contentHash,
});
test('applies_title_summary_topics_people_action_items_and_enqueues_link_job', async () => {
  const n = await note();
  f.emitted.length = 0;
  await f.repos.classification.apply(n.id, input(n));
  expect(await f.repos.notes.get(n.id)).toMatchObject({
    title: 'AI title',
    aiSummary: 'Summary',
    aiStatus: 'done',
    topics: [{ name: 'planning' }],
    people: [{ name: 'Ayşe Kaya' }],
  });
  expect(await f.db.select('SELECT * FROM action_items WHERE note_id=?', [n.id])).toHaveLength(1);
  expect(await f.db.select("SELECT * FROM ai_jobs WHERE kind='link'", [])).toHaveLength(1);
  expect(f.emitted).toHaveLength(1);
});
test('an applied AI title leaves the note classified, so it is not classified again', async () => {
  const n = await note();
  await f.repos.classification.apply(n.id, input(n));
  const after = (await f.repos.notes.get(n.id))!;
  expect(after.title).toBe('AI title');
  expect(after.contentHash).not.toBe(n.contentHash);
  expect(after.aiHash).toBe(after.contentHash);
});
test('respects_locked_category_and_project_and_unknown_ids_are_ignored', async () => {
  const n = await note();
  const c = await f.repos.categories.create({ name: 'Mine', createdBy: 'user' });
  const p = await f.repos.projects.create({ name: 'Mine', createdBy: 'user' });
  await f.repos.notes.setFiling(n.id, { categoryId: c.id, projectId: p.id }, 'user');
  await f.repos.classification.apply(n.id, {
    ...input(n),
    category: { existingId: 'unknown', confidence: 1 },
    project: { existingId: 'unknown', confidence: 1 },
    people: [{ existingId: 'unknown', name: 'Unknown' }],
  });
  expect(await f.repos.notes.get(n.id)).toMatchObject({
    categoryId: c.id,
    projectId: p.id,
    aiCategoryId: null,
    aiProjectId: null,
  });
});
test('category_cap_uses_fallback', async () => {
  let fallback = '';
  for (let i = 0; i < 12; i++)
    fallback = (await f.repos.categories.create({ name: `Category ${i}`, createdBy: 'user' })).id;
  const n = await note();
  await f.repos.classification.apply(n.id, {
    ...input(n),
    category: { existingId: null, newName: 'Thirteenth', fallbackId: fallback, confidence: 1 },
  });
  expect((await f.repos.notes.get(n.id))?.categoryId).toBe(fallback);
  expect(await f.repos.categories.list()).toHaveLength(12);
});
test('project_requires_confidence_075_and_dedupes_alias', async () => {
  const p = await f.repos.projects.create({ name: 'Nuvio App', aliases: ['Nuvio'], createdBy: 'user' });
  const n = await note();
  await f.repos.classification.apply(n.id, {
    ...input(n),
    project: { existingId: null, newName: 'nuvio', confidence: 0.9 },
  });
  expect((await f.repos.notes.get(n.id))?.projectId).toBe(p.id);
  const second = await note();
  await f.repos.classification.apply(second.id, {
    ...input(second),
    project: { existingId: null, newName: 'New', confidence: 0.74 },
  });
  expect((await f.repos.notes.get(second.id))?.projectId).toBeNull();
});
test('private_note_is_rejected_and_short_note_gets_category_only', async () => {
  const n = await note();
  await f.repos.notes.setPrivate(n.id, true);
  f.emitted.length = 0;
  await f.repos.classification.apply(n.id, input(n));
  expect(f.emitted).toHaveLength(0);
  expect((await f.repos.notes.get(n.id))?.aiSummary).toBeNull();
  const short = await note('Hello');
  await f.repos.classification.apply(short.id, input(short));
  expect(await f.repos.notes.get(short.id)).toMatchObject({
    title: '',
    aiSummary: null,
    projectId: null,
    topics: [],
    people: [],
  });
});
test('reports_project_needs_brief_after_three_and_undo_created_project_deletes_when_empty', async () => {
  let projectId = '';
  for (let i = 0; i < 3; i++) {
    const n = await note();
    const result = await f.repos.classification.apply(n.id, {
      ...input(n),
      project: { existingId: null, newName: 'Project', confidence: 1 },
    });
    if (result.createdProject) projectId = result.createdProject.id;
    expect(result.projectNeedsBrief).toBe(i === 2 ? projectId : null);
  }
  const n = await note();
  const result = await f.repos.classification.apply(n.id, {
    ...input(n),
    project: { existingId: null, newName: 'Empty soon', confidence: 1 },
  });
  await f.repos.classification.undoCreatedEntity(n.id, { kind: 'project', id: result.createdProject!.id });
  expect(await f.repos.projects.get(result.createdProject!.id)).toBeNull();
});
test('stale_hash_applies_but_preserves_latest_body_and_classified_hash', async () => {
  const n = await note();
  await f.repos.notes.update(n.id, { bodyMd: 'A newer body with a small change' });
  await f.repos.classification.apply(n.id, input(n));
  expect(await f.repos.notes.get(n.id)).toMatchObject({
    bodyMd: 'A newer body with a small change',
    aiHash: n.contentHash,
    aiStatus: 'done',
  });
});
test('privacy_change_during_planning_blocks_every_derived_write', async () => {
  const n = await note();
  const batch = f.db.batch.bind(f.db);
  let intercepted = false;
  f.db.batch = async (statements) => {
    if (!intercepted && statements.some((s) => s.sql.includes('classification_guard'))) {
      intercepted = true;
      await f.db.execute("UPDATE notes SET ai_excluded=1,ai_status='skipped' WHERE id=?", [n.id]);
    }
    return batch(statements);
  };
  f.emitted.length = 0;
  await f.repos.classification.apply(n.id, input(n));
  expect((await f.repos.notes.get(n.id))?.aiSummary).toBeNull();
  for (const table of ['categories', 'people', 'topics', 'note_people', 'note_topics', 'action_items', 'ai_jobs'])
    expect(await f.db.select(`SELECT * FROM ${table}`)).toHaveLength(0);
  expect(f.emitted).toHaveLength(0);
});
test('user_title_and_body_changed_during_planning_are_not_overwritten', async () => {
  const n = await note();
  const batch = f.db.batch.bind(f.db);
  let intercepted = false;
  f.db.batch = async (statements) => {
    if (!intercepted && statements.some((s) => s.sql.includes('classification_guard'))) {
      intercepted = true;
      await f.repos.notes.update(n.id, { title: 'Manual decision', bodyMd: 'Current user content' });
    }
    return batch(statements);
  };
  await f.repos.classification.apply(n.id, input(n));
  expect(await f.repos.notes.get(n.id)).toMatchObject({
    title: 'Manual decision',
    titleSource: 'user',
    bodyMd: 'Current user content',
    aiSummary: 'Summary',
  });
  expect((await f.repos.search.notes('Manual decision'))[0]?.noteId).toBe(n.id);
});

test('category_cap_and_normalized_project_dedupe_survive_competing_creation', async () => {
  let fallback = '';
  for (let i = 0; i < 11; i++)
    fallback = (await f.repos.categories.create({ name: `Category ${i}`, createdBy: 'user' })).id;
  const n = await note();
  const batch = f.db.batch.bind(f.db);
  let raced = false;
  let projectId = '';
  f.db.batch = async (statements) => {
    if (!raced) {
      raced = true;
      await f.repos.categories.create({ name: 'Twelfth', createdBy: 'user' });
      projectId = (await f.repos.projects.create({ name: 'Işık', aliases: ['İstanbul'], createdBy: 'user' })).id;
    }
    await batch(statements);
  };
  const result = await f.repos.classification.apply(n.id, {
    ...input(n),
    category: { existingId: null, newName: 'Thirteenth', fallbackId: fallback, confidence: 1 },
    project: { existingId: null, newName: 'istanbul', confidence: 1 },
  });
  expect(await f.repos.categories.list()).toHaveLength(12);
  expect(await f.repos.projects.list()).toHaveLength(1);
  expect(await f.repos.notes.get(n.id)).toMatchObject({ categoryId: fallback, projectId });
  expect(result.createdCategory).toBeNull();
  expect(result.createdProject).toBeNull();
});

test('classification_indexes_committed_user_topics_and_mentions', async () => {
  const old = await f.repos.people.create({
    name: 'Old Person',
    handle: 'old',
    createdBy: 'user',
    isTeamMember: false,
  });
  const fresh = await f.repos.people.create({
    name: 'New Person',
    handle: 'fresh',
    createdBy: 'user',
    isTeamMember: false,
  });
  const n = await note('Original #oldtag @old');
  const batch = f.db.batch.bind(f.db);
  let raced = false;
  f.db.batch = async (statements) => {
    if (!raced) {
      raced = true;
      await f.repos.notes.update(n.id, { bodyMd: 'Current #newtag @fresh' });
    }
    await batch(statements);
  };
  await f.repos.classification.apply(n.id, { ...input(n), people: [], topics: ['classification'] });
  const [indexed] = await f.db.select<{ topics: string; people: string }>(
    'SELECT topics,people FROM notes_fts WHERE note_id=?',
    [n.id],
  );
  expect(indexed?.topics).toContain('newtag');
  expect(indexed?.topics).not.toContain('oldtag');
  expect(indexed?.topics).toContain('classification');
  expect(indexed?.people).toContain('new person');
  expect(indexed?.people).not.toContain('old person');
  expect((await f.repos.notes.get(n.id))?.people.map((p) => p.id)).toEqual([fresh.id]);
  expect(old.id).not.toBe(fresh.id);
});
