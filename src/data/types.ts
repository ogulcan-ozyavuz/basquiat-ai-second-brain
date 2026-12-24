// Domain types shared by every layer. Source of truth: PRODUCT.md §9 (schema) — rows are mapped to camelCase.

export type Id = string; // ULID
export type Millis = number; // ms since Unix epoch, UTC
export type IsoDate = string; // 'YYYY-MM-DD', local date

export const PALETTE = ['violet', 'emerald', 'tangerine', 'fuchsia', 'azure', 'amber', 'rose', 'teal'] as const;
export type PaletteKey = (typeof PALETTE)[number];

export type Actor = 'user' | 'ai';
export type NoteSource = 'capture' | 'editor' | 'ai' | 'import';
export type AiStatus = 'pending' | 'queued' | 'running' | 'done' | 'failed' | 'skipped';
export type TaskStatus = 'todo' | 'in_progress' | 'blocked' | 'done';
export const TASK_STATUSES: readonly TaskStatus[] = ['todo', 'in_progress', 'blocked', 'done'];
export type Priority = 'low' | 'normal' | 'high' | 'urgent';
export type TaskCreatedVia = 'capture' | 'board' | 'note' | 'ai';
export type LinkKind = 'wikilink' | 'ai' | 'manual';

export type TableName =
  | 'settings'
  | 'categories'
  | 'projects'
  | 'people'
  | 'notes'
  | 'topics'
  | 'note_topics'
  | 'note_people'
  | 'note_links'
  | 'tasks'
  | 'task_updates'
  | 'action_items'
  | 'note_versions'
  | 'ai_jobs'
  | 'ai_requests'
  | 'ai_actions'
  | 'chat_threads'
  | 'chat_messages'
  | 'ai_usage'
  | 'wispr_imports';

export interface DbChange {
  tables: TableName[];
  ids?: Id[];
}

// ── Filing entities ─────────────────────────────────────────────────────────

export interface Category {
  id: Id;
  name: string;
  description: string;
  color: PaletteKey;
  position: string;
  createdBy: 'system' | 'user' | 'ai';
  createdAt: Millis;
  updatedAt: Millis;
  archivedAt: Millis | null;
}
export interface CategoryWithCount extends Category {
  noteCount: number;
}

export interface Project {
  id: Id;
  name: string;
  aliases: string[];
  description: string;
  color: PaletteKey;
  status: 'active' | 'archived';
  briefMd: string | null;
  briefUpdatedAt: Millis | null;
  briefNoteCount: number;
  createdBy: Actor;
  createdAt: Millis;
  updatedAt: Millis;
}
export interface ProjectWithCount extends Project {
  noteCount: number;
  lastNoteAt: Millis | null;
}

export interface Person {
  id: Id;
  name: string;
  handle: string; // no '@'
  role: string;
  color: PaletteKey;
  isTeamMember: boolean;
  createdBy: Actor;
  createdAt: Millis;
  updatedAt: Millis;
  archivedAt: Millis | null;
}
export interface PersonWithCounts extends Person {
  noteCount: number;
  openTaskCount: number;
}
export interface PersonRef {
  id: Id;
  name: string;
  handle: string;
  color: PaletteKey;
}

export interface Topic {
  id: Id;
  name: string;
}

// ── Notes ───────────────────────────────────────────────────────────────────

export interface Note {
  id: Id;
  title: string;
  titleSource: Actor;
  bodyMd: string;
  source: NoteSource;
  sourceDetail: string | null;
  categoryId: Id | null;
  categorySource: Actor | null;
  aiCategoryId: Id | null;
  projectId: Id | null;
  projectSource: Actor | null;
  aiProjectId: Id | null;
  pinned: boolean;
  aiExcluded: boolean;
  contentHash: string;
  aiStatus: AiStatus;
  aiHash: string | null;
  aiSummary: string | null;
  aiKeyPoints: string[];
  aiInsight: string | null;
  aiLanguage: string | null;
  aiError: string | null;
  aiUpdatedAt: Millis | null;
  createdAt: Millis;
  updatedAt: Millis;
  deletedAt: Millis | null;
}

export interface NoteDetail extends Note {
  people: Array<PersonRef & { linkSource: 'mention' | 'ai' }>;
  topics: Array<Topic & { source: Actor }>;
}

/** Row shape for timelines and lists. `snippet` = first 200 chars of the body as plain text. */
export interface NoteListItem {
  id: Id;
  title: string;
  titleSource: Actor;
  snippet: string;
  source: NoteSource;
  sourceDetail: string | null;
  categoryId: Id | null;
  projectId: Id | null;
  pinned: boolean;
  aiStatus: AiStatus;
  aiExcluded: boolean;
  createdAt: Millis;
  updatedAt: Millis;
  deletedAt: Millis | null;
  people: PersonRef[];
}

export interface NoteFilter {
  /** `null` = uncategorized notes only; `undefined` = any. */
  categoryId?: Id | null;
  projectId?: Id;
  personId?: Id;
  source?: NoteSource;
  /** e.g. `'wispr'` for Wispr Flow dictations (PRODUCT F16). */
  sourceDetail?: string;
  from?: Millis;
  to?: Millis;
  sort?: 'newest' | 'oldest';
}

export interface Page {
  limit: number;
  offset: number;
}

/** A note's filing with provenance; used to undo AI filing changes (PRODUCT §10.6.3). */
export interface FilingState {
  categoryId: Id | null;
  categorySource: Actor | null;
  projectId: Id | null;
  projectSource: Actor | null;
}

export interface NoteVersion {
  id: Id;
  noteId: Id;
  title: string;
  bodyMd: string;
  reason: 'before_ai_edit' | 'before_restore' | 'hourly';
  createdAt: Millis;
}

// ── Links & search ──────────────────────────────────────────────────────────

export interface NoteLink {
  id: Id;
  srcId: Id;
  dstId: Id | null;
  dstTitle: string | null;
  kind: LinkKind;
  status: 'active' | 'rejected';
  reason: string | null;
  strength: number | null;
  createdAt: Millis;
}

/** A note on the other side of a link, ready to render in the Links tab. */
export interface LinkedNoteRef {
  linkId: Id | null; // null for "same project" rows
  noteId: Id;
  title: string;
  categoryId: Id | null;
  createdAt: Millis;
  reason: string | null;
  strength: number | null;
}

export interface LinkCandidate {
  id: Id;
  title: string;
  createdAt: Millis;
  summary: string; // ai_summary or first 300 chars of body
}

export interface SearchFilter {
  projectId?: Id;
  personId?: Id;
  categoryId?: Id;
  from?: Millis;
  to?: Millis;
  /** Restrict to these notes (used for note-neighborhood scope). */
  noteIds?: Id[];
}

export interface SearchHit {
  noteId: Id;
  title: string;
  /** Original-text snippet around the first match, ≤ 160 chars. */
  snippet: string;
  /** [start, end) character ranges inside `snippet` to highlight. */
  highlights: Array<[number, number]>;
  categoryId: Id | null;
  projectId: Id | null;
  createdAt: Millis;
  summary: string | null;
}

export interface PaletteResults {
  notes: SearchHit[];
  tasks: Array<{ id: Id; title: string; status: TaskStatus; assignee: PersonRef | null }>;
  projects: Project[];
  people: Person[];
}

// ── Tasks ───────────────────────────────────────────────────────────────────

export interface Task {
  id: Id;
  title: string;
  bodyMd: string;
  status: TaskStatus;
  position: string;
  assigneeId: Id | null; // null = me
  projectId: Id | null;
  sourceNoteId: Id | null;
  dueDate: IsoDate | null;
  priority: Priority;
  createdVia: TaskCreatedVia;
  createdAt: Millis;
  updatedAt: Millis;
  lastActivityAt: Millis;
  completedAt: Millis | null;
  deletedAt: Millis | null;
}

export interface TaskCard extends Task {
  assignee: PersonRef | null;
  projectName: string | null;
  projectColor: PaletteKey | null;
  sourceNoteTitle: string | null;
  updateCount: number;
}

export type TaskUpdateKind = 'created' | 'comment' | 'status' | 'assignee' | 'due' | 'priority';
export interface TaskUpdate {
  id: Id;
  taskId: Id;
  kind: TaskUpdateKind;
  /** Comment markdown, or JSON `{"from":…,"to":…}` for change kinds. */
  body: string;
  createdAt: Millis;
}

export interface ActionItem {
  id: Id;
  noteId: Id;
  title: string;
  assigneePersonId: Id | null;
  dueDate: IsoDate | null;
  state: 'open' | 'converted' | 'dismissed';
  taskId: Id | null;
  createdAt: Millis;
}

export interface TeamStat {
  personId: Id;
  open: number;
  blocked: number;
  overdue: number;
}

// ── AI bookkeeping ──────────────────────────────────────────────────────────

export type AiJobKind = 'classify' | 'link' | 'project_brief';
export interface AiJob {
  id: Id;
  kind: AiJobKind;
  targetId: Id;
  status: 'queued' | 'running' | 'done' | 'failed';
  attempts: number;
  runAfter: Millis;
  lastError: string | null;
  createdAt: Millis;
  updatedAt: Millis;
}

export type AiFeature = 'classify' | 'link' | 'project_brief' | 'note_actions' | 'ask';

export interface AiRequest {
  id: Id;
  noteId: Id | null;
  prompt: string;
  responseMd: string | null;
  status: 'running' | 'done' | 'failed' | 'cancelled';
  createdAt: Millis;
}

export type AiActionState = 'proposed' | 'applied' | 'rejected' | 'undone';
export interface AiAction {
  id: Id;
  requestId: Id;
  tool: string;
  input: unknown;
  inverse: unknown | null;
  state: AiActionState;
  createdAt: Millis;
  appliedAt: Millis | null;
}

export interface AiUsageRow {
  feature: AiFeature;
  model: string;
  inputTokens: number;
  outputTokens: number;
  cacheReadTokens: number;
}

/** Output of the classify job, validated and mapped by src/ai (PRODUCT §10.3), applied by the data layer (F5). */
export interface ClassificationInput {
  title: string;
  language: string;
  category: { existingId: Id | null; newName?: string; fallbackId?: Id; confidence: number };
  project: { existingId: Id | null; newName?: string; newDescription?: string; confidence: number } | null;
  people: Array<{ existingId: Id | null; name: string }>;
  topics: string[];
  summary: string;
  keyPoints: string[];
  insight: string | null;
  actionItems: Array<{ title: string; assigneeName: string | null; dueDate: IsoDate | null }>;
  /** The note's content_hash at the time the AI read it. */
  classifiedHash: string;
}

export interface ClassificationOutcome {
  createdCategory: Category | null;
  createdProject: Project | null;
  /** Project id when it now has ≥ 3 classified notes since its last brief (enqueue project_brief). */
  projectNeedsBrief: Id | null;
}

export interface ClassificationContext {
  categories: Array<Pick<Category, 'id' | 'name' | 'description'>>;
  projects: Array<Pick<Project, 'id' | 'name' | 'aliases' | 'description'> & { topTopics: string[] }>;
  people: Array<Pick<Person, 'id' | 'name' | 'handle' | 'isTeamMember'>>;
  topics: string[]; // 200 most used
}

export interface ProjectOverview {
  project: Project;
  noteCount: number;
  people: Array<PersonRef & { noteCount: number }>;
  /** Chronological, ≤ limit, excludes private and deleted notes. */
  timeline: Array<{ noteId: Id; date: Millis; title: string; summary: string }>;
}

// ── Chat ────────────────────────────────────────────────────────────────────

export type ChatScope =
  { kind: 'all' } | { kind: 'note'; id: Id } | { kind: 'project'; id: Id } | { kind: 'person'; id: Id };

export interface ChatThread {
  id: Id;
  scope: ChatScope;
  title: string;
  createdAt: Millis;
  updatedAt: Millis;
}

export interface Citation {
  kind: 'note' | 'task';
  id: Id;
}

export interface ChatMessage {
  id: Id;
  threadId: Id;
  role: 'user' | 'assistant';
  contentMd: string;
  citations: Citation[];
  toolTrace: Array<{ tool: string; summary: string }> | null;
  createdAt: Millis;
}

// ── Graph ───────────────────────────────────────────────────────────────────

export type GraphNodeKind = 'note' | 'project' | 'person' | 'category' | 'topic';
export interface GraphNode {
  /** Prefixed id: 'note:<ULID>', 'project:<ULID>', 'person:<ULID>', 'category:<ULID>', 'topic:<ULID>'. */
  id: string;
  kind: GraphNodeKind;
  entityId: Id;
  label: string;
  /** Identity color: note → its category color; hubs → their own color; topic → null. */
  color: PaletteKey | null;
  /** Hubs: number of linked notes. Notes: 1. */
  weight: number;
  pinned: boolean;
  createdAt: Millis | null; // notes only
  categoryId: Id | null; // notes only
}
export type GraphEdgeKind = 'project' | 'person' | 'category' | 'topic' | 'wikilink' | 'ai' | 'manual';
export interface GraphEdge {
  source: string; // GraphNode.id
  target: string;
  kind: GraphEdgeKind;
}
export interface GraphData {
  nodes: GraphNode[];
  edges: GraphEdge[];
}
