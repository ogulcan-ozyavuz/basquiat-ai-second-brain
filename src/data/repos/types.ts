// Repository contracts. Every UI, capture and AI module talks to data only through these interfaces.
// Spec: PRODUCT.md §8 (behavior), §9 (schema, invariants), §10 (AI rules that touch data).
// Rules for every implementation:
//  - All multi-row writes go through one `db.batch` (atomic).
//  - Every committed write calls `ctx.emit({ tables, ids })` exactly once, after the commit (invariant 5).
//  - Reads exclude soft-deleted notes/tasks unless the method says otherwise.
//  - Methods that read for AI (`forAi` in the name or doc) exclude private notes (`ai_excluded = 1`, invariant 3).
import type { Db } from '../db';
import type {
  ActionItem,
  Actor,
  AiAction,
  AiActionState,
  AiJob,
  AiJobKind,
  AiRequest,
  AiUsageRow,
  Category,
  CategoryWithCount,
  ChatMessage,
  ChatScope,
  ChatThread,
  Citation,
  ClassificationContext,
  ClassificationInput,
  ClassificationOutcome,
  DbChange,
  GraphData,
  Id,
  IsoDate,
  LinkCandidate,
  LinkedNoteRef,
  Millis,
  FilingState,
  Note,
  NoteDetail,
  NoteFilter,
  NoteLink,
  NoteListItem,
  NoteSource,
  NoteVersion,
  Page,
  PaletteKey,
  PaletteResults,
  Person,
  PersonWithCounts,
  Priority,
  Project,
  ProjectOverview,
  ProjectWithCount,
  SearchFilter,
  SearchHit,
  Task,
  TaskCard,
  TaskCreatedVia,
  TaskStatus,
  TaskUpdate,
  TeamStat,
  Topic,
} from '../types';

export interface RepoContext {
  db: Db;
  /** Broadcast a committed change (wired to `db://changed` by the app). */
  emit(change: DbChange): void;
  /** Injectable clock for tests. */
  now(): Millis;
}

// ── Settings ────────────────────────────────────────────────────────────────

/** JSON key/value store. Known keys: see PRODUCT.md (`ui.*`, `capture.draft.*`, `ai.*`, `shortcuts.*`, `onboarding.done`). */
export interface SettingsRepo {
  get<T>(key: string, fallback: T): Promise<T>;
  set(key: string, value: unknown): Promise<void>;
  delete(key: string): Promise<void>;
}

// ── Categories / projects / people / topics ────────────────────────────────

export interface CategoriesRepo {
  /** Ordered by `position`. Counts exclude deleted notes. */
  list(opts?: { includeArchived?: boolean }): Promise<CategoryWithCount[]>;
  get(id: Id): Promise<Category | null>;
  /** Color defaults to the least-used palette key among categories (DESIGN §3.1.3). Position = last. */
  create(input: {
    name: string;
    description?: string;
    color?: PaletteKey;
    createdBy: 'system' | 'user' | 'ai';
  }): Promise<Category>;
  update(id: Id, patch: { name?: string; description?: string; color?: PaletteKey }): Promise<Category>;
  /** Places `id` between the given neighbours (null = list edge). */
  reorder(id: Id, beforeId: Id | null, afterId: Id | null): Promise<void>;
  /** Archives; its notes get `category_id = NULL`, `category_source = NULL` and a queued classify job (F14). */
  archive(id: Id): Promise<void>;
  /** Inserts the 5 defaults of PRODUCT §9.2 if no category exists. Idempotent. */
  seedDefaults(): Promise<void>;
}

export interface ProjectsRepo {
  /** Default: active only, ordered by most recent note. */
  list(opts?: { status?: 'active' | 'archived' | 'all' }): Promise<ProjectWithCount[]>;
  get(id: Id): Promise<Project | null>;
  create(input: {
    name: string;
    description?: string;
    aliases?: string[];
    color?: PaletteKey;
    createdBy: Actor;
  }): Promise<Project>;
  update(
    id: Id,
    patch: {
      name?: string;
      description?: string;
      aliases?: string[];
      color?: PaletteKey;
      status?: 'active' | 'archived';
    },
  ): Promise<Project>;
  /** Moves all notes and tasks from source to target, appends source name + aliases to target aliases, deletes source (F10, AC10.1). */
  merge(sourceId: Id, targetId: Id): Promise<void>;
  /** Case- and diacritic-insensitive match on name or any alias (uses normalizeForSearch). */
  findByNameOrAlias(name: string): Promise<Project | null>;
  /** Normalized prefix match on name or alias, active projects only (task `#project` token). */
  matchPrefix(query: string, limit?: number): Promise<Project[]>;
  /** Saves the brief only if every source note is still visible to AI and still in the project. */
  setBrief(id: Id, briefMd: string, noteCount: number, sourceNoteIds: Id[]): Promise<void>;
  /** Non-deleted, non-private notes in the project with ai_status = 'done'. */
  classifiedNoteCount(id: Id): Promise<number>;
  /** For the ask agent's `project_overview` tool (PRODUCT §10.7). Excludes private and deleted notes. */
  overviewForAi(id: Id, opts?: { limit?: number }): Promise<ProjectOverview>;
}

export interface PeopleRepo {
  /** Ordered by name. */
  list(opts?: { teamOnly?: boolean; includeArchived?: boolean }): Promise<PersonWithCounts[]>;
  get(id: Id): Promise<Person | null>;
  /** Handle defaults to a unique slug of the name (`slugHandle`, suffix -2, -3… on collision). */
  create(input: {
    name: string;
    handle?: string;
    role?: string;
    isTeamMember: boolean;
    color?: PaletteKey;
    createdBy: Actor;
  }): Promise<Person>;
  update(
    id: Id,
    patch: { name?: string; handle?: string; role?: string; isTeamMember?: boolean; color?: PaletteKey },
  ): Promise<Person>;
  /** Rejects with `PersonHasOpenTasksError` when the person has open (not done, not deleted) tasks (F12). */
  archive(id: Id): Promise<void>;
  /** Normalized prefix match on name words or handle; excludes archived. */
  search(query: string, opts?: { teamOnly?: boolean; limit?: number }): Promise<Person[]>;
  /** Normalized exact match on handle, full name or first name. Team members win ties. */
  resolve(nameOrHandle: string): Promise<Person | null>;
}

export class PersonHasOpenTasksError extends Error {
  constructor(public readonly openTaskCount: number) {
    super(`Person has ${openTaskCount} open task(s); reassign them first.`);
    this.name = 'PersonHasOpenTasksError';
  }
}

/** Compare-and-set failure: the note's content_hash no longer equals the caller's expected hash. Nothing was written. */
export class NoteConflictError extends Error {
  constructor(public readonly noteId: string) {
    super('The note changed since it was read.');
    this.name = 'NoteConflictError';
  }
}

export interface TopicsRepo {
  /** Most used topics (by note count, non-deleted notes). */
  top(limit: number): Promise<Array<Topic & { noteCount: number }>>;
}

// ── Notes ───────────────────────────────────────────────────────────────────

export interface CreateNoteInput {
  title?: string;
  bodyMd: string;
  source: NoteSource;
  sourceDetail?: string | null;
  aiExcluded?: boolean;
  categoryId?: Id | null;
  projectId?: Id | null;
  /** Who chose categoryId/projectId when given. Default 'user'. */
  filingBy?: Actor;
  /** Enqueue a classify job now (capture saves). Ignored when aiExcluded or setting `ai.autoOrganize` is false. */
  enqueueClassify: boolean;
  /** When the thought happened, if not now (imports). Default now; `updated_at` is always now. */
  createdAt?: Millis;
}

export interface NotesRepo {
  /**
   * Inserts the note, its FTS row, mentions (`@handle` → note_people 'mention'), hashtags (`#tag` → note_topics 'user')
   * and wikilinks (`[[Title]]` → note_links 'wikilink'), in one batch. ai_status: 'skipped' if private,
   * 'queued' if a job was enqueued, else 'pending'.
   */
  create(input: CreateNoteInput): Promise<Note>;
  get(id: Id): Promise<NoteDetail | null>;
  /** Missing ids are skipped. `forAi: true` also skips private notes. */
  getMany(ids: Id[], opts?: { forAi?: boolean }): Promise<NoteDetail[]>;
  /**
   * Saves title/body (F4 §3–4): content_hash = sha256(title + "\n" + body_md), FTS row, mention/hashtag/wikilink sync,
   * hourly snapshot, title_source → 'user' when the title changes. A title change rewrites `[[Old]]` → `[[New]]`
   * in notes whose wikilink rows point to this note, and resolves dangling wikilinks whose dst_title equals the new title.
   * `wikilinkTargets` (from the editor) pins the chosen note id per `[[Title]]`, in order of appearance.
   * `expectedContentHash` (AI writers): the write commits only if the stored content_hash still equals it, checked inside
   * the same transaction; otherwise rejects with `NoteConflictError` and writes nothing.
   */
  update(
    id: Id,
    patch: { title?: string; bodyMd?: string; wikilinkTargets?: Array<{ title: string; noteId: Id | null }> },
    opts?: { expectedContentHash?: string },
  ): Promise<Note>;
  /** Sets category/project. by='user' sets *_source='user' (locks). by='ai' never overwrites a user-locked field. */
  setFiling(id: Id, patch: { categoryId?: Id | null; projectId?: Id | null }, by: Actor): Promise<Note>;
  /** AI-written title; ignored when title_source = 'user' and the title is not empty. */
  setAiTitle(id: Id, title: string): Promise<void>;
  /**
   * Undo of an AI filing change (PRODUCT §10.6.3): restores ids AND sources to `previous`, but only if the note's
   * current category_id/project_id still equal `expected` (what the AI set). Returns false on conflict, changing nothing.
   */
  restoreFiling(
    id: Id,
    previous: FilingState,
    expected: Pick<FilingState, 'categoryId' | 'projectId'>,
  ): Promise<boolean>;
  setPinned(id: Id, pinned: boolean): Promise<void>;
  /** Privacy rules of PRODUCT §10.9 (clears AI outputs, cancels jobs, resets brief count; off → re-queues classify). */
  setPrivate(id: Id, isPrivate: boolean): Promise<void>;
  /** `done` only returns an already-classified note to its last applied result (an abandoned run). */
  setAiState(
    id: Id,
    state: { status: 'queued' | 'running' | 'failed' | 'pending' | 'done'; error?: string | null },
  ): Promise<void>;
  trash(id: Id): Promise<void>;
  restore(id: Id): Promise<void>;
  purge(id: Id): Promise<void>;
  /** Permanently deletes notes trashed before `before`. Returns the count. */
  purgeTrashedBefore(before: Millis): Promise<number>;
  /** Pinned notes first (newest/oldest within), then by created_at per `filter.sort` (default newest). */
  list(filter: NoteFilter, page: Page): Promise<NoteListItem[]>;
  count(filter: NoteFilter): Promise<number>;
  /** Notes per category for the IdentityBar (PRODUCT F9). `categoryId` null = uncategorized. */
  categoryDistribution(filter: NoteFilter): Promise<Array<{ categoryId: Id | null; count: number }>>;
  /** Notes per mentioned/AI-detected person within the filter (project page IdentityBar). */
  personDistribution(filter: NoteFilter): Promise<Array<{ personId: Id; count: number }>>;
  listTrash(): Promise<NoteListItem[]>;
  /** Case-insensitive title prefix lookup among non-deleted notes, most recently updated first (wikilink autocomplete). */
  findByTitlePrefix(prefix: string, limit?: number): Promise<Array<{ id: Id; title: string; updatedAt: Millis }>>;
  /** KR2: notes with ai_category_id set, and how many still have category_id = ai_category_id. */
  filingAccuracy(): Promise<{ total: number; kept: number }>;
}

export interface VersionsRepo {
  /** Newest first. */
  list(noteId: Id): Promise<NoteVersion[]>;
  /** Stores a snapshot and prunes to the latest 50 for the note. */
  snapshot(noteId: Id, reason: NoteVersion['reason']): Promise<NoteVersion>;
  /**
   * Snapshots 'before_restore', then writes the version's title/body through NotesRepo.update semantics.
   * `expectedContentHash`: same compare-and-set as NotesRepo.update (used by AI undo); rejects with NoteConflictError.
   */
  restore(versionId: Id, opts?: { expectedContentHash?: string }): Promise<Note>;
}

// ── Links & search ──────────────────────────────────────────────────────────

export interface LinksRepo {
  /** Links tab data (F6 §6): incoming wikilinks, active AI links (either direction), latest 10 same-project notes. */
  forNote(
    noteId: Id,
  ): Promise<{ backlinks: LinkedNoteRef[]; aiRelated: LinkedNoteRef[]; sameProject: LinkedNoteRef[] }>;
  /** This note's outgoing wikilinks, one per distinct title (pin rule F4 §4), to restore editor pins on load. */
  wikilinkTargets(noteId: Id): Promise<Array<{ title: string; noteId: Id | null; categoryId: Id | null }>>;
  /** F6 §3 candidate set for the link job: FTS top 20 + 30 latest same-project + notes sharing ≥ 2 topics; ≤ limit (30). Excludes self, private, deleted, rejected pairs. */
  candidatesForAi(noteId: Id, limit?: number): Promise<LinkCandidate[]>;
  /** Replaces this note's active AI links (kind 'ai', src = noteId). Keeps rejected rows so they are never re-added. */
  replaceAi(noteId: Id, related: Array<{ noteId: Id; strength: number; reason: string }>): Promise<void>;
  addManual(srcId: Id, dstId: Id, reason: string | null): Promise<NoteLink>;
  /** Marks an AI link rejected (AC6.3). */
  reject(linkId: Id): Promise<void>;
  remove(linkId: Id): Promise<void>;
}

export interface SearchRepo {
  /**
   * FTS5 over normalized text (normalizeForSearch). Query tokens become prefix terms joined by AND; "quoted phrases"
   * stay phrases. Rank: bm25 weights title 10, topics 4, people 3, body 1, then recency. Excludes deleted notes;
   * `forAi: true` also excludes private notes.
   */
  notes(query: string, opts?: { limit?: number; filter?: SearchFilter; forAi?: boolean }): Promise<SearchHit[]>;
  /** Command palette groups (F13). */
  palette(query: string): Promise<PaletteResults>;
}

// ── Classification (data side of F5) ───────────────────────────────────────

export interface ClassificationRepo {
  /** Prompt context of PRODUCT §10.3: categories, active projects (+ aliases, top 3 topics), people, 200 top topics. */
  contextForAi(): Promise<ClassificationContext>;
  /**
   * Applies a validated classification in one batch, following every rule of PRODUCT F5 §2 (locks, 12-category cap,
   * project confidence ≥ 0.75 + alias dedupe, people upsert, AI topics replace, action items replace, ai_status 'done',
   * ai_hash = input.classifiedHash) and enqueues the `link` job. Notes shorter than 12 characters get category only.
   */
  apply(noteId: Id, input: ClassificationInput): Promise<ClassificationOutcome>;
  /** Undo for the "created by AI" toast (F5 §3): detaches the note and deletes the category/project if now empty. */
  undoCreatedEntity(noteId: Id, entity: { kind: 'category' | 'project'; id: Id }): Promise<void>;
}

// ── Tasks ───────────────────────────────────────────────────────────────────

export interface CreateTaskInput {
  title: string;
  bodyMd?: string;
  assigneeId?: Id | null;
  projectId?: Id | null;
  sourceNoteId?: Id | null;
  dueDate?: IsoDate | null;
  priority?: Priority;
  status?: TaskStatus;
  createdVia: TaskCreatedVia;
}

export type BoardScope = { scope: 'mine' } | { scope: 'team'; personIds?: Id[] };
export interface BoardFilter {
  projectId?: Id;
  due?: 'overdue' | 'today' | 'week';
  /** Done tasks completed within this many days (default 7). `null` = all done tasks. */
  doneWithinDays?: number | null;
  /** Local "today" for due filters and overdue (injectable for tests). */
  today?: IsoDate;
}

export interface TasksRepo {
  /** Position = top of its status column. Writes a 'created' update. Assignee must be a team member (else rejects). */
  create(input: CreateTaskInput): Promise<Task>;
  get(id: Id): Promise<TaskCard | null>;
  /** Writes 'assignee' / 'due' / 'priority' updates for those changes; bumps last_activity_at. */
  update(
    id: Id,
    patch: {
      title?: string;
      bodyMd?: string;
      assigneeId?: Id | null;
      projectId?: Id | null;
      dueDate?: IsoDate | null;
      priority?: Priority;
    },
  ): Promise<Task>;
  /** Moves to `status` between neighbours (fractional index); writes a 'status' update when status changes; sets/clears completed_at. */
  move(id: Id, to: { status: TaskStatus; beforeId?: Id | null; afterId?: Id | null }): Promise<Task>;
  /** Soft delete. */
  remove(id: Id): Promise<void>;
  restore(id: Id): Promise<void>;
  /**
   * Board cards. 'mine' → assignee_id IS NULL; 'team' → assignee_id IS NOT NULL (KR4 invariant), optionally limited
   * to personIds. Ordered by status (todo, in_progress, blocked, done) then position.
   */
  board(scope: BoardScope, filter?: BoardFilter): Promise<TaskCard[]>;
  /** Number of done tasks hidden by doneWithinDays (for "Show N older"). */
  olderDoneCount(scope: BoardScope, withinDays: number): Promise<number>;
  /** Ask agent's list_tasks tool (PRODUCT §10.7). */
  queryForAi(filter: {
    assignee?: 'me' | Id;
    status?: TaskStatus;
    projectId?: Id;
    dueBefore?: IsoDate;
  }): Promise<TaskCard[]>;
  teamStats(today: IsoDate): Promise<TeamStat[]>;
}

export interface TaskUpdatesRepo {
  /** Oldest first. */
  list(taskId: Id): Promise<TaskUpdate[]>;
  /** Adds a comment and bumps the task's last_activity_at (clears "stale", AC12.2). */
  addComment(taskId: Id, bodyMd: string): Promise<TaskUpdate>;
}

export interface ActionItemsRepo {
  listForNote(noteId: Id): Promise<ActionItem[]>;
  /** Creates a task (created_via 'note', source_note_id = note, project = note's project), marks the item converted. */
  convert(id: Id, opts?: { assigneeId?: Id | null }): Promise<Task>;
  dismiss(id: Id): Promise<void>;
}

// ── AI bookkeeping ──────────────────────────────────────────────────────────

export interface JobsRepo {
  /** Idempotent: no-op when a queued/running job of the same kind+target exists. */
  enqueue(kind: AiJobKind, targetId: Id, runAfter?: Millis): Promise<void>;
  /** Oldest ready job by priority classify > link > project_brief; marks it running and increments attempts. */
  claimNext(now: Millis): Promise<AiJob | null>;
  complete(id: Id): Promise<void>;
  /** retryAt → back to queued with run_after = retryAt; null → failed. */
  fail(id: Id, error: string, retryAt: Millis | null): Promise<void>;
  /** Running jobs whose updated_at is older than `olderThan` go back to queued. Returns count. */
  recoverStuck(olderThan: Millis): Promise<number>;
  cancelForTarget(targetId: Id): Promise<void>;
  counts(): Promise<{ queued: number; running: number; failed: number }>;
}

export interface AiLogRepo {
  createRequest(input: { noteId: Id | null; prompt: string }): Promise<AiRequest>;
  finishRequest(id: Id, result: { status: 'done' | 'failed' | 'cancelled'; responseMd: string | null }): Promise<void>;
  addAction(
    requestId: Id,
    action: { tool: string; input: unknown; inverse: unknown | null; state: AiActionState },
  ): Promise<AiAction>;
  setActionState(id: Id, state: AiActionState, inverse?: unknown | null): Promise<void>;
  getRequest(id: Id): Promise<AiRequest | null>;
  getAction(id: Id): Promise<AiAction | null>;
  actionsForRequest(requestId: Id): Promise<AiAction[]>;
  /** Latest requests for a note, newest first, with their actions. */
  requestsForNote(noteId: Id, limit?: number): Promise<Array<AiRequest & { actions: AiAction[] }>>;
  recordUsage(row: AiUsageRow): Promise<void>;
  usageSince(since: Millis): Promise<AiUsageRow[]>;
}

export interface ChatRepo {
  /** Threads of exactly this scope, newest first. */
  threads(scope: ChatScope, limit?: number): Promise<ChatThread[]>;
  createThread(scope: ChatScope, title: string): Promise<ChatThread>;
  renameThread(id: Id, title: string): Promise<void>;
  messages(threadId: Id): Promise<ChatMessage[]>;
  addMessage(
    threadId: Id,
    msg: {
      role: 'user' | 'assistant';
      contentMd: string;
      citations?: Citation[];
      toolTrace?: Array<{ tool: string; summary: string }> | null;
    },
  ): Promise<ChatMessage>;
}

// ── Graph & export ─────────────────────────────────────────────────────────

export interface GraphRepo {
  /**
   * Full graph per PRODUCT F6 §1–2 (hub-and-spoke): non-deleted notes, active projects, people with ≥ 2 notes or team
   * members, categories, topics with ≥ 3 notes; edges note→hub, active wikilinks (resolved), active AI/manual links.
   */
  build(): Promise<GraphData>;
}

/** Pure helper contract implemented in src/data/graph.ts: BFS through all edges from a node, depth 1–3. */
export type LocalSubgraph = (graph: GraphData, rootNodeId: string, depth: number) => GraphData;

export interface ExportRepo {
  /** Markdown with YAML front matter (title, created, updated, category, project, people, topics) — F17. */
  noteMarkdown(noteId: Id): Promise<{ fileName: string; content: string }>;
  /** All non-deleted notes as `<Category>/<YYYY-MM-DD> <title>.md` (sanitized, " (2)" suffix on duplicates). */
  allNotes(): Promise<Array<{ relPath: string; content: string }>>;
}

// ── Wispr Flow dictations (PRODUCT F16) ────────────────────────────────────

export interface DictationImport {
  /** Wispr `History.transcriptEntityId`. */
  entryId: string;
  bodyMd: string;
  app: string | null;
  appName: string | null;
  dictatedAt: Millis;
}

export interface DictationsRepo {
  /**
   * Creates the note (`source 'import'`, `source_detail 'wispr'`, created at the dictation time, classify queued)
   * and its `wispr_imports` row in one batch. An entry already in the ledger fails the whole batch.
   */
  import(entry: DictationImport): Promise<Note>;
  /** Which of these entry ids were ever imported (including ones whose note was trashed or purged). */
  importedIds(entryIds: string[]): Promise<Set<string>>;
  /** Dictation time of the newest imported entry, or null. */
  newestDictatedAt(): Promise<Millis | null>;
  /** Where a Wispr note was dictated; null for other notes. */
  sourceFor(noteId: Id): Promise<{ app: string | null; appName: string | null } | null>;
}

// ── Aggregate ──────────────────────────────────────────────────────────────

export interface Repos {
  settings: SettingsRepo;
  categories: CategoriesRepo;
  projects: ProjectsRepo;
  people: PeopleRepo;
  topics: TopicsRepo;
  notes: NotesRepo;
  versions: VersionsRepo;
  links: LinksRepo;
  search: SearchRepo;
  classification: ClassificationRepo;
  tasks: TasksRepo;
  taskUpdates: TaskUpdatesRepo;
  actionItems: ActionItemsRepo;
  jobs: JobsRepo;
  aiLog: AiLogRepo;
  chat: ChatRepo;
  graph: GraphRepo;
  exporter: ExportRepo;
  dictations: DictationsRepo;
}
