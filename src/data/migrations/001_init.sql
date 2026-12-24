CREATE TABLE settings (
  key   TEXT PRIMARY KEY,
  value TEXT NOT NULL                                  -- JSON
);

CREATE TABLE categories (
  id          TEXT PRIMARY KEY,
  name        TEXT NOT NULL COLLATE NOCASE UNIQUE,
  description TEXT NOT NULL DEFAULT '',
  color       TEXT NOT NULL,                           -- palette key: violet|emerald|tangerine|fuchsia|azure|amber|rose|teal
  position    TEXT NOT NULL,                           -- fractional index
  created_by  TEXT NOT NULL CHECK (created_by IN ('system','user','ai')),
  created_at  INTEGER NOT NULL,
  updated_at  INTEGER NOT NULL,
  archived_at INTEGER
);

CREATE TABLE projects (
  id               TEXT PRIMARY KEY,
  name             TEXT NOT NULL COLLATE NOCASE UNIQUE,
  aliases          TEXT NOT NULL DEFAULT '[]',          -- JSON array of strings
  description      TEXT NOT NULL DEFAULT '',
  color            TEXT NOT NULL,
  status           TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','archived')),
  brief_md         TEXT,
  brief_updated_at INTEGER,
  brief_note_count INTEGER NOT NULL DEFAULT 0,          -- classified notes in project when brief was made
  created_by       TEXT NOT NULL CHECK (created_by IN ('user','ai')),
  created_at       INTEGER NOT NULL,
  updated_at       INTEGER NOT NULL
);

CREATE TABLE people (
  id             TEXT PRIMARY KEY,
  name           TEXT NOT NULL,
  handle         TEXT NOT NULL COLLATE NOCASE UNIQUE,   -- no '@'; [a-z0-9._-]; ascii-folded slug of name
  role           TEXT NOT NULL DEFAULT '',
  color          TEXT NOT NULL,
  is_team_member INTEGER NOT NULL DEFAULT 0 CHECK (is_team_member IN (0,1)),
  created_by     TEXT NOT NULL CHECK (created_by IN ('user','ai')),
  created_at     INTEGER NOT NULL,
  updated_at     INTEGER NOT NULL,
  archived_at    INTEGER
);

CREATE TABLE notes (
  id               TEXT PRIMARY KEY,
  title            TEXT NOT NULL DEFAULT '',
  title_source     TEXT NOT NULL DEFAULT 'user' CHECK (title_source IN ('user','ai')),
  body_md          TEXT NOT NULL DEFAULT '',
  source           TEXT NOT NULL CHECK (source IN ('capture','editor','ai','import')),
  source_detail    TEXT,
  category_id      TEXT REFERENCES categories(id) ON DELETE SET NULL,
  category_source  TEXT CHECK (category_source IN ('ai','user')),
  ai_category_id   TEXT,
  project_id       TEXT REFERENCES projects(id) ON DELETE SET NULL,
  project_source   TEXT CHECK (project_source IN ('ai','user')),
  ai_project_id    TEXT,
  pinned           INTEGER NOT NULL DEFAULT 0 CHECK (pinned IN (0,1)),
  ai_excluded      INTEGER NOT NULL DEFAULT 0 CHECK (ai_excluded IN (0,1)),
  content_hash     TEXT NOT NULL,
  ai_status        TEXT NOT NULL DEFAULT 'pending'
                   CHECK (ai_status IN ('pending','queued','running','done','failed','skipped')),
  ai_hash          TEXT,
  ai_summary       TEXT,
  ai_key_points    TEXT,                                -- JSON array of strings
  ai_insight       TEXT,
  ai_language      TEXT,                                -- BCP-47, e.g. 'tr', 'en'
  ai_error         TEXT,
  ai_updated_at    INTEGER,
  created_at       INTEGER NOT NULL,
  updated_at       INTEGER NOT NULL,
  deleted_at       INTEGER
);
CREATE INDEX idx_notes_created  ON notes(created_at DESC);
CREATE INDEX idx_notes_category ON notes(category_id);
CREATE INDEX idx_notes_project  ON notes(project_id);
CREATE INDEX idx_notes_ai       ON notes(ai_status);

CREATE TABLE topics (
  id   TEXT PRIMARY KEY,
  name TEXT NOT NULL COLLATE NOCASE UNIQUE              -- lowercase, 1–3 words
);

CREATE TABLE note_topics (
  note_id  TEXT NOT NULL REFERENCES notes(id) ON DELETE CASCADE,
  topic_id TEXT NOT NULL REFERENCES topics(id) ON DELETE CASCADE,
  source   TEXT NOT NULL CHECK (source IN ('ai','user')),   -- user = #hashtag in body
  PRIMARY KEY (note_id, topic_id)
);

CREATE TABLE note_people (
  note_id   TEXT NOT NULL REFERENCES notes(id) ON DELETE CASCADE,
  person_id TEXT NOT NULL REFERENCES people(id) ON DELETE CASCADE,
  source    TEXT NOT NULL CHECK (source IN ('mention','ai')),
  PRIMARY KEY (note_id, person_id)
);
CREATE INDEX idx_note_people_person ON note_people(person_id);

CREATE TABLE note_links (
  id         TEXT PRIMARY KEY,
  src_id     TEXT NOT NULL REFERENCES notes(id) ON DELETE CASCADE,
  dst_id     TEXT REFERENCES notes(id) ON DELETE CASCADE,   -- NULL = unresolved wikilink
  dst_title  TEXT,                                          -- wikilink text as written
  kind       TEXT NOT NULL CHECK (kind IN ('wikilink','ai','manual')),
  status     TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','rejected')),
  reason     TEXT,
  strength   REAL,
  created_at INTEGER NOT NULL
);
CREATE UNIQUE INDEX idx_links_pair ON note_links(src_id, dst_id, kind) WHERE dst_id IS NOT NULL;
CREATE INDEX idx_links_dst ON note_links(dst_id);
CREATE INDEX idx_links_unresolved ON note_links(dst_title) WHERE dst_id IS NULL;

CREATE TABLE tasks (
  id               TEXT PRIMARY KEY,
  title            TEXT NOT NULL,
  body_md          TEXT NOT NULL DEFAULT '',
  status           TEXT NOT NULL DEFAULT 'todo' CHECK (status IN ('todo','in_progress','blocked','done')),
  position         TEXT NOT NULL,                       -- fractional index within (assignee bucket, status)
  assignee_id      TEXT REFERENCES people(id) ON DELETE RESTRICT,  -- NULL = me
  project_id       TEXT REFERENCES projects(id) ON DELETE SET NULL,
  source_note_id   TEXT REFERENCES notes(id) ON DELETE SET NULL,
  due_date         TEXT,                                -- YYYY-MM-DD local
  priority         TEXT NOT NULL DEFAULT 'normal' CHECK (priority IN ('low','normal','high','urgent')),
  created_via      TEXT NOT NULL CHECK (created_via IN ('capture','board','note','ai')),
  created_at       INTEGER NOT NULL,
  updated_at       INTEGER NOT NULL,
  last_activity_at INTEGER NOT NULL,
  completed_at     INTEGER,
  deleted_at       INTEGER
);
CREATE INDEX idx_tasks_board ON tasks(assignee_id, status, position);

CREATE TABLE task_updates (
  id         TEXT PRIMARY KEY,
  task_id    TEXT NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
  kind       TEXT NOT NULL CHECK (kind IN ('created','comment','status','assignee','due','priority')),
  body       TEXT NOT NULL,                             -- comment markdown, or JSON {"from":…,"to":…}
  created_at INTEGER NOT NULL
);
CREATE INDEX idx_task_updates_task ON task_updates(task_id, created_at);

CREATE TABLE action_items (
  id                 TEXT PRIMARY KEY,
  note_id            TEXT NOT NULL REFERENCES notes(id) ON DELETE CASCADE,
  title              TEXT NOT NULL,
  assignee_person_id TEXT REFERENCES people(id) ON DELETE SET NULL,
  due_date           TEXT,
  state              TEXT NOT NULL DEFAULT 'open' CHECK (state IN ('open','converted','dismissed')),
  task_id            TEXT REFERENCES tasks(id) ON DELETE SET NULL,
  created_at         INTEGER NOT NULL
);

CREATE TABLE note_versions (
  id         TEXT PRIMARY KEY,
  note_id    TEXT NOT NULL REFERENCES notes(id) ON DELETE CASCADE,
  title      TEXT NOT NULL,
  body_md    TEXT NOT NULL,
  reason     TEXT NOT NULL CHECK (reason IN ('before_ai_edit','before_restore','hourly')),
  created_at INTEGER NOT NULL
);
CREATE INDEX idx_versions_note ON note_versions(note_id, created_at DESC);

CREATE TABLE ai_jobs (
  id         TEXT PRIMARY KEY,
  kind       TEXT NOT NULL CHECK (kind IN ('classify','link','project_brief')),
  target_id  TEXT NOT NULL,                             -- note id or project id
  status     TEXT NOT NULL CHECK (status IN ('queued','running','done','failed')),
  attempts   INTEGER NOT NULL DEFAULT 0,
  run_after  INTEGER NOT NULL,
  last_error TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE UNIQUE INDEX idx_jobs_active ON ai_jobs(kind, target_id) WHERE status IN ('queued','running');
CREATE INDEX idx_jobs_ready ON ai_jobs(status, run_after);

CREATE TABLE ai_requests (
  id          TEXT PRIMARY KEY,
  note_id     TEXT REFERENCES notes(id) ON DELETE CASCADE,
  prompt      TEXT NOT NULL,
  response_md TEXT,
  status      TEXT NOT NULL CHECK (status IN ('running','done','failed','cancelled')),
  created_at  INTEGER NOT NULL
);

CREATE TABLE ai_actions (
  id         TEXT PRIMARY KEY,
  request_id TEXT NOT NULL REFERENCES ai_requests(id) ON DELETE CASCADE,
  tool       TEXT NOT NULL,
  input      TEXT NOT NULL,                             -- JSON tool input
  inverse    TEXT,                                      -- JSON undo recipe (§10.6.3)
  state      TEXT NOT NULL CHECK (state IN ('proposed','applied','rejected','undone')),
  created_at INTEGER NOT NULL,
  applied_at INTEGER
);

CREATE TABLE chat_threads (
  id         TEXT PRIMARY KEY,
  scope_kind TEXT NOT NULL CHECK (scope_kind IN ('all','note','project','person')),
  scope_id   TEXT,
  title      TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE chat_messages (
  id         TEXT PRIMARY KEY,
  thread_id  TEXT NOT NULL REFERENCES chat_threads(id) ON DELETE CASCADE,
  role       TEXT NOT NULL CHECK (role IN ('user','assistant')),
  content_md TEXT NOT NULL,
  citations  TEXT NOT NULL DEFAULT '[]',                -- JSON [{"kind":"note"|"task","id":"…"}] in marker order
  tool_trace TEXT,                                      -- JSON [{tool, summary}]
  created_at INTEGER NOT NULL
);

CREATE TABLE ai_usage (
  id                TEXT PRIMARY KEY,
  feature           TEXT NOT NULL CHECK (feature IN ('classify','link','project_brief','note_actions','ask')),
  model             TEXT NOT NULL,
  input_tokens      INTEGER NOT NULL,
  output_tokens     INTEGER NOT NULL,
  cache_read_tokens INTEGER NOT NULL DEFAULT 0,
  created_at        INTEGER NOT NULL
);

CREATE VIRTUAL TABLE notes_fts USING fts5(
  note_id UNINDEXED,
  title, body, topics, people,                           -- all stored normalized (§10.10)
  tokenize = 'unicode61 remove_diacritics 2'
);
