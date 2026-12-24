# Basquiat — Product Specification

> Status: v1 spec · Owner: Ogulcan (single user, engineering manager) · Platform: macOS (Tauri 2)
> Companion: `DESIGN.md` (visual layer). This file defines what the product does, how it behaves,
> its data, its AI system and its architecture. Builders plan and implement from these two files.

---

## 1. Summary

Basquiat is a local-first Mac app for capturing every thought in under a second and letting AI keep it
organized. A global shortcut opens a floating capture panel from anywhere; a second shortcut adds a task.
Claude reads every note, files it under a category and a project, extracts people and topics, and links
related notes into an Obsidian-style knowledge graph. Tasks live on a personal Kanban board, and tasks
that mention a teammate with `@` go to a separate Team board, so a manager can delegate and follow up.
An AI command bar acts on the open note, and an Ask AI chat answers questions about past notes with
citations.

## 2. Background

- **Today:** notes are scattered across apps and dictation tools (Wispr Flow for speech-to-text).
  Organizing them takes effort, so it doesn't happen, and later recall ("what did we decide in project X
  last month?") means digging.
- **Why now:** LLMs are now good and cheap enough to classify and link every note automatically. Tool use
  lets them act on the notes, not just talk about them. The user already dictates with Wispr Flow, so
  capture can be voice-first with no extra integration work in v1.
- **Who decides:** one user. This is a personal tool; there is no team rollout.

## 3. Objective and key results

**Objective:** capture costs nothing, organization happens by itself, and any past note, project
history or delegated task is one question or one click away.

| # | Key result | Measured by |
|---|---|---|
| KR1 | Shortcut → panel visible and accepting keystrokes in ≤ 150 ms (p95) | Timing log in dev builds (`performance.now()` from the Rust event timestamp to the first focus event) |
| KR2 | ≥ 85% of AI-filed notes keep the AI's category after 4 weeks of use | Settings › AI "Filing accuracy" = notes where `category_id = ai_category_id` / notes with `ai_category_id` |
| KR3 | Ask AI answers 9 of 10 self-test project-history questions with at least one correct citation | Manual test script in §15 M4 |
| KR4 | 0 team tasks appear on My tasks and 0 personal tasks on Team | Invariant tests on the board queries |

## 4. User and jobs

**Segment (v1, only one):** Ogulcan, an engineering manager who writes or dictates many short notes a
day in Turkish and English, runs a team of about 5–15 people, and wants to delegate and follow up
without a separate project-management tool.

| Job | When it happens |
|---|---|
| J1 Capture now | A thought, decision or to-do appears during a meeting, a call or deep work |
| J2 Stay organized without effort | Always; manual filing never happens |
| J3 Recall | Preparing a 1:1, a project review, or answering "what happened with X?" |
| J4 Delegate and follow up | Assigning work to a teammate and checking it later |

### 4.1 Value propositions (6-part)

**J1 + J2: Capture and organize**

- **Who:** a manager with a steady stream of short notes.
- **Why:** get thoughts out of the head instantly and find them later.
- **What before:** notes go to whatever app is open (or a Wispr dictation lands in a random text field).
  Nothing is filed, so the notes are effectively lost.
- **How:** ⌃⌥N anywhere opens a floating panel. Type or dictate, press ⌘↵, and the panel is gone. In the
  background Claude titles the note, files it, tags people and topics, and links it.
- **What after:** a single, tidy library where every note has a category, a project and connections,
  with zero filing work.
- **Alternatives:** Apple Notes (fast but no organization), Obsidian (powerful but manual linking, no
  quick capture panel), Notion AI (slow, cloud, heavy). Basquiat beats them on capture speed plus
  automatic filing and linking.

**J3: Recall**

- **Who:** the same user before meetings and reviews.
- **Why:** reconstruct the history of a project or a person quickly.
- **What before:** search by keyword, open ten notes, piece the story together.
- **How:** Ask AI searches notes with filters, reads the relevant ones and answers with citations. Each
  project has an AI-maintained brief. The graph shows every note around a project.
- **What after:** "What did we decide about Nuvio pricing in November?" gets a cited answer in seconds.
- **Alternatives:** keyword search or a general chatbot with copy-pasted notes. Basquiat has the context
  already and cites sources.

**J4: Delegate and follow up**

- **Who:** the manager.
- **Why:** assign small tasks quickly and see who is stuck.
- **What before:** tasks live in chat messages, memory or a heavy tool the team doesn't use for small
  things.
- **How:** ⌃⌥T, type `@ayse send the Q1 numbers fri`, Enter. The task lands on Ayşe's column on the Team
  board, never on the user's own board. Overdue and stale tasks stand out; each task keeps an updates log.
- **What after:** a single view of everything delegated, by person or by status, kept separate from the
  user's own work.
- **Alternatives:** Jira/Linear (too heavy for personal delegation), Things/Todoist (no team view).

**Value statement:** Basquiat turns everything you write or say into an organized, connected, searchable
memory, and keeps what you've delegated in plain sight, without you ever filing anything.

## 5. Product principles

1. **Capture beats everything.** Nothing (AI, network, migrations, sync) may slow down or block capture.
   Capture writes to the local DB first; AI runs afterwards.
2. **AI organizes; the user decides.** AI may file, title, link and propose. Any value the user sets
   manually is locked and never overwritten by AI. Every AI change is visible (`Sparkles` provenance) and
   reversible: command-bar actions have per-action Undo (F7); background filing and titles are reversed by
   editing the value, which also locks it; AI-created categories and projects get an Undo toast (F5).
   Summaries, key points, links and project briefs are regenerable outputs, not user data, so they
   have no undo history. *(Builder call.)*
3. **Local-first and private.** Data lives in one SQLite file on the Mac. Notes leave the machine only for
   Anthropic API calls, never for private notes, and never for telemetry.
4. **Keyboard-first.** Every action has a shortcut or is reachable through the command palette.
5. **One design language.** `DESIGN.md` is binding.

## 6. Scope

### 6.1 In v1

| Area | Features |
|---|---|
| Capture | Global Quick Note (⌃⌥N) and Quick Task (⌃⌥T) panel; Wispr Flow dictation works in it; every Wispr Flow dictation made anywhere becomes a note (F16) |
| Notes | Markdown editor (TipTap), titles, pins, private-from-AI flag, wikilinks `[[…]]`, mentions `@…`, hashtags `#…`, images (paste, drop, pick), trash with 30-day retention, version history for safety |
| Organization | AI categories, projects, people, topics, titles, summaries, key points, insights, action items |
| Views | All notes timeline; category, project, person pages; 3-pane main window; command palette search |
| Graph | Right-panel graph (Local/Global), full graph view, filters, Links tab |
| AI | AI command bar on notes (with tool actions and undo), Ask AI chat with citations and scopes, project briefs |
| Tasks | My tasks Kanban, Team Kanban (by status / by person), task detail with updates log, AI action items → tasks |
| App | Menu bar item, launch at login, onboarding, settings, daily backups, Markdown export |

### 6.2 Later (v1.x / v2), designed for but not built

- Import: Obsidian vault, Apple Notes, Notion export.
- Dark mode (tokens are semantic, so it is a token swap).
- File attachments other than images in notes.
- Due-date reminders and notifications.
- Embedding-based semantic search (local model).
- Team members using the app (sync, accounts). The data model keeps stable ULIDs and `updated_at` on
  every row so sync can be added.
- iPhone capture.

### 6.3 Non-goals (v1)

- Meeting recording, audio and video. The references' video tiles and player are not part of the product.
- Real-time collaboration, sharing links, accounts, cloud storage.
- A web or Windows version.
- Full project management (sprints, estimates, dependencies, Gantt).

### 6.4 Anti-goals (failure even if it "works")

- Capture panel that appears late, steals focus wrongly, or loses a draft.
- AI that silently rewrites or refiles things the user set by hand.
- A cluttered graph that looks like a hairball (hub-and-spoke design prevents N² edges, §10.5).
- A UI that drifts from `DESIGN.md`: generic-looking components, colored chrome, square buttons.
- Team tasks leaking into the personal board, or the reverse.

## 7. Surfaces and information architecture

### 7.1 Windows

| Window | Purpose | Lifecycle |
|---|---|---|
| Main | 3-pane app (`DESIGN.md` §7.1) | Created at launch. The close button hides it (app keeps running). ⌘Q quits. Dock icon click shows it |
| Quick Capture | Floating note/task panel (`DESIGN.md` §7.3) | Created hidden at launch. Shown by shortcuts or the menu bar; hidden on save, Esc or blur |
| Menu bar item | New note, New task, Open, Settings, Quit | Always present (can be turned off in Settings; then Dock icon remains) |

### 7.2 Sidebar map and routes

| Sidebar | Route | Center | Right panel |
|---|---|---|---|
| Library › All notes | `/notes` | Timeline | Graph (Global) |
| Library › Dictations | `/dictations` | Timeline of Wispr Flow notes (F16); shown while Wispr Flow is on or such notes exist | Graph (Global) |
| Library › My tasks | `/tasks` | Personal board | Hidden by default |
| Library › Team | `/team` | Team board | Hidden by default |
| Library › Graph | `/graph` | Full graph (spans right) | — |
| Categories › {name} | `/category/:id` | Timeline filtered + category header | Graph (Global, filtered) |
| Projects › {name} | `/project/:id` | Project brief + timeline | Graph (Global, filtered) |
| Team › {person} | `/person/:id` | Person header + Notes/Tasks tabs | Graph (Global, filtered) |
| (any note) | `/note/:id` | Note view | Graph (Local) / Ask AI / Links |
| User menu › Trash | `/trash` | Deleted notes (restore, delete forever) | Hidden |
| User menu › Settings | dialog `?settings=<section>` | — | — |

- Sidebar "Projects" lists active projects sorted by most recent note; archived projects live in a
  "Show archived" footer row.
- Sidebar "Team" lists people with `is_team_member = 1` and their open task counts.
- Router: React Router (current major, v8 at build time) with a hash router (the Tauri asset protocol has no server routes). History
  supports ⌘[ / ⌘].

## 8. Feature specifications

Every feature lists behavior and **acceptance criteria (AC)**. ACs are testable statements; a feature is
done when all of its ACs pass.

### F1. Quick Note capture

**Behavior**

1. ⌃⌥N (configurable) anywhere in macOS shows the Quick Capture panel in Note mode on the screen that has
   the mouse cursor (`DESIGN.md` §7.3).
2. The editor is focused immediately. If an unsaved draft exists from a previous dismissal, it is
   restored with the cursor at the end.
3. The user types or dictates (Wispr Flow inserts text into the focused editor). Markdown shortcuts work.
   `@` opens person autocomplete; `[[` opens note autocomplete; `#word` becomes a tag.
4. ⌘↵ saves: the note is written to the DB with `source = 'capture'`, empty title, `ai_status = 'queued'`,
   and a `classify` job is enqueued. The panel shows the "✓ Saved" tag for 450 ms and hides.
5. Esc or clicking outside hides the panel and keeps the draft. Drafts are written to `settings` keys
   `capture.draft.note` / `capture.draft.task` 300 ms after every change (not only on dismissal), so a
   crash loses at most the last 300 ms of typing. An empty draft is discarded. *(Builder call.)*
5a. The footer has a "Private" toggle chip (⌘⇧L while the panel is focused). A note saved as private gets
   `ai_excluded = 1` and no classify job. *(Builder call.)*
6. After hiding: if the main window was not the frontmost window before the shortcut, the app hides
   (`NSApp hide`) so focus returns to the previous app. If the main window was frontmost, it stays.
7. Tab switches to Task mode, keeping each mode's draft separately.

**AC**

- AC1.1 With the app running in the background and another app focused, ⌃⌥N shows the panel and the first
  typed character appears in the editor (measured ≤ 150 ms p95 on an M-series Mac).
- AC1.2 ⌘↵ with text creates exactly one note row; the note appears at the top of All notes in the main
  window within 300 ms, without a manual refresh.
- AC1.3 Esc, then ⌃⌥N again, restores the exact draft text.
- AC1.4 After save, the previously focused app is frontmost again and receives keystrokes.
- AC1.5 Wispr Flow dictation into the open panel inserts the dictated text (manual check).
- AC1.6 Capture works with no network and no API key; the note shows "Organizing…" or, with no key, no
  AI chip.
- AC1.7 Pressing the shortcut while the panel is visible hides it (toggle).

### F2. Quick Task capture

**Behavior**

1. ⌃⌥T (configurable) shows the panel in Task mode: a single-line input.
2. Live parsing (local, deterministic, §8.2.1) shows chips under the input for assignee, due date,
   priority and project, plus the destination line ("Goes to My tasks" / "Goes to Team board · Name").
3. `@` opens autocomplete of team members (↑/↓/Enter). The last item is "Add '{query}' to team", which
   creates a person (`is_team_member = 1`, handle = slug of the query) inline.
4. Enter saves the task: assignee set → Team board, otherwise My tasks. Status `todo`, position at the top
   of the To do column, `created_via = 'capture'`. A `created` entry is added to its updates log.
5. Clicking a chip's ✕ removes that parsed value and keeps the token as plain title text.

#### 8.2.1 Task grammar

| Token | Meaning | Examples |
|---|---|---|
| `@handle` | Assignee if the person is a team member; first such token wins; later ones stay in the title | `@ayse`, `@Ayşe` (diacritic- and case-insensitive match on handle or first name) |
| `@me` | Explicitly mine | `@me` |
| Date words (English) | Due date via `chrono-node` (`forwardDate: true`) | `today`, `tomorrow`, `fri`, `next monday`, `dec 28`, `in 3 days` |
| Date words (Turkish) | Due date via a local table | `bugün`, `yarın`, `öbür gün`, `pazartesi`…`pazar` and `pzt sal çar per cum cmt paz`, `haftaya` / `gelecek hafta` (= next Monday), `ay sonu` (= last day of the month) |
| Numeric dates | Day-first | `28.12`, `28/12`, `28.12.2026` |
| `!urgent` `!u` `!acil` | Priority urgent | |
| `!high` `!h` `!yüksek` | Priority high | |
| `!low` `!l` `!düşük` | Priority low | |
| `#name` | Project if it prefix-matches a project name or alias (diacritic-insensitive); otherwise stays in the title | `#nuvio` |

Rules: weekday names mean the next date with that weekday strictly after today. Parsed spans are removed
from the title; the remaining text is trimmed with collapsed spaces. An empty title after parsing blocks
saving and shows "Add a task title".

**AC**

- AC2.1 `@ayse prepare Q1 report fri !high` (Ayşe is a team member) creates a task titled
  "prepare Q1 report", assignee Ayşe, due next Friday, priority high, visible on Team board and not on
  My tasks.
- AC2.2 `call the bank yarın` creates a personal task due tomorrow on My tasks.
- AC2.3 `@zeynep review deck` where Zeynep doesn't exist: autocomplete offers "Add 'zeynep' to team";
  choosing it creates the person and the task on her new Team column.
- AC2.4 Parser unit tests cover every row of the grammar table, including Turkish diacritics and year
  rollover (`28.12` in late December, `05.01` in late December → next year).

### F3. Main window shell

**Behavior**

- 3-pane layout, collapse rules, resize and persistence per `DESIGN.md` §7.1.
- ⌘\ toggles the sidebar rail; ⌘. toggles the right panel; widths and states persist (`settings` keys
  `ui.sidebar`, `ui.rightPanel.open`, `ui.rightPanel.width`, `ui.rightPanel.tab`).
- Window size and position persist (Tauri window-state plugin).
- ⌘N creates a new empty note (`source = 'editor'`) and opens it with the cursor in the title.

**AC**

- AC3.1 States survive an app restart.
- AC3.2 At 1000×640 the layout follows the width rules with no overlapping elements.

### F4. Note view and editor

**Behavior**

1. Layout per `DESIGN.md` §8.2: NoteHeader, TabCard (Note · Summary · Tasks), AI command bar.
2. Editor: TipTap 3 with StarterKit, Placeholder, Link, TaskList/TaskItem, a Mention extension for people
   (`@`), a custom Wikilink node (`[[`), a Hashtag mark (`#`), an Image node, and Markdown round-trip via
   `@tiptap/markdown`. **Markdown is the canonical storage format** (`notes.body_md`).
3. Autosave 600 ms after the last change and on blur, route change and window hide. The title saves the
   same way. Saving updates `content_hash` (SHA-256 of `title + "\n" + body_md`), `updated_at`, the FTS
   row, mentions (`note_people` with `source = 'mention'`), hashtags (`note_topics` with
   `source = 'user'`) and wikilinks (`note_links` with `kind = 'wikilink'`).
4. Wikilinks are written as `[[Title]]` in Markdown (portable), but resolution is stored by ID in
   `note_links`. Autocomplete shows the date next to duplicate titles, and the chosen note's ID is
   saved with the link. Pins are per distinct title within a note: every `[[Same]]` occurrence in one
   note points to the same target (first pinned occurrence wins), so a note can't link two different
   notes that share a literal title (v1 limitation). When a note loads, its `[[Title]]` nodes get their
   IDs back from its `note_links` rows (matched by `dst_title`). A new link typed by hand resolves to
   the most recently updated non-deleted note with that title (case-insensitive). Unresolved links are
   stored with `dst_id = NULL` and `dst_title` and resolve automatically when a note with that title
   appears. Renaming a note rewrites `[[Old title]]` to `[[New title]]` only in notes whose link row
   points to the renamed note's ID (one batch transaction). *(Builder call.)*
5. Category and project chips change filing; a manual change sets `category_source`/`project_source` to
   `'user'` (locked from AI).
6. Note menu (`⋯`): Pin/Unpin, Private from AI (toggle, §10.9), Move to category…, Move to project…,
   Version history, Insert image…, Export as Markdown, Move to trash.
7. Version history: a snapshot (`note_versions`) is stored before every AI edit of user content (the note
   actions agent's `replace_note` / `append_to_note`; classification only fills empty or AI-owned titles
   and takes no snapshot), before every restore,
   and at most once per hour while the note is being edited. Keep the latest 50 per note. The dialog
   lists versions with time and reason, previews one, and restores it.
8. Delete moves the note to trash (`deleted_at`), shows an Undo toast, and removes it from views, graph
   and AI retrieval. Trash purges notes older than 30 days on app start.
9. Images. Paste (e.g. a ⌘⌃⇧4 screenshot), drop image files from Finder, or Note menu › Insert image… (open
   dialog, several at once) in the note editor. Each image is copied to
   `~/Library/Application Support/com.ogulcan.basquiat/attachments/<ULID>.<ext>` (PNG, JPEG, GIF, WebP;
   the type comes from the file's bytes; max 25 MB; anything else shows a toast and is skipped) and written
   to the body as `![alt](attachments/<name>)`, so exported notes keep working. Several images keep their
   order; dropped ones land at the drop point. Images show as blocks (`DESIGN.md` §3.2), can be selected,
   dragged and deleted; a missing file shows a placeholder. Read-only editors and Quick Capture take no
   images. Copying image nodes and pasting them elsewhere in a note restores the images. Search, list
   snippets, classification and Ask AI read an image as its alt text, never the file name; the note actions
   agent sees the image lines and is told to keep them. On main-window start, stored images older than
   24 h that no note body (trash included) or saved version mentions are deleted.

**AC**

- AC4.1 Typing in the editor and quitting within 1 s loses nothing (blur/hide flush).
- AC4.2 Markdown round-trip: a fixture file with every element in `DESIGN.md` §3.2 editor typography
  loads and saves back byte-identical (after normalization of trailing whitespace).
- AC4.3 `[[Nuvio pricing sync]]` links to that note; renaming that note updates the link text in the
  linking note.
- AC4.4 A manually changed category stays after the AI re-classifies the note.
- AC4.5 Restoring a version replaces title and body and creates a `before_restore` snapshot.
- AC4.6 A pasted or dropped image appears inline, is saved as `![](attachments/<name>)`, and is still shown
  after the note is reopened and after an app restart; a non-image or > 25 MB file is refused with a toast.
- AC4.7 Searching a file extension (`png`) finds nothing; searching an image's alt text finds its note.
- AC4.8 An image used only by a note's older version survives the startup cleanup.

### F5. AI organization (classify)

**Behavior**

1. Triggers:
   - Capture save → enqueue immediately.
   - Editor: when `content_hash ≠ ai_hash` and the note has been idle for 30 s (or the user navigated
     away), and either the note was never classified, or the line-level change ratio vs. the last
     classified text is ≥ 0.2, or ≥ 120 characters changed in length. (Store the classified text's line
     hashes in memory or recompute from the last version; the simple length/ratio check is enough.)
   - Manual: "Re-organize" in the Summary tab.
2. The `classify` job sends the note plus context to the **fast model** and receives a structured result
   (§10.3). The app then, in one transaction:
   - sets `title` if `title` is empty or `title_source = 'ai'`;
   - sets category and project unless the user locked them (`*_source = 'user'`); always records
     `ai_category_id` / `ai_project_id`;
   - creates a new category only if the AI proposed one and fewer than 12 active categories exist,
     otherwise uses the AI's fallback choice from the existing list;
   - creates a new project only if the AI's `project.confidence ≥ 0.75` and no existing project or alias
     matches the name case- and diacritic-insensitively;
   - upserts people (new people get `is_team_member = 0`, `created_by = 'ai'`) and `note_people` rows
     with `source = 'ai'` (mention rows are kept);
   - replaces AI topics (`note_topics` with `source = 'ai'`), reusing existing topics;
   - writes summary, key points, insight, language;
   - replaces open `action_items` for the note (keeps converted and dismissed ones, skipping duplicates
     by normalized title);
   - sets `ai_status = 'done'`, `ai_hash = content_hash`, `ai_updated_at`;
   - enqueues a `link` job and, if the project now has ≥ 3 new classified notes since its last brief,
     a `project_brief` job.
3. A toast appears only when AI creates a new category or project: "New project 'Nuvio' created by AI ·
   Undo" (Undo merges the note back to no project and deletes the empty project).
4. Notes shorter than 12 characters are classified with category only (no project, no summary).

**AC**

- AC5.1 A captured note gets a title, category and summary within 10 s p50 (online).
- AC5.2 Locked category/project values are never changed by classify (unit test with a fake AI client).
- AC5.3 With 12 active categories, a proposed new category is not created; the fallback is used.
- AC5.4 A note mentioning "Nuvio" twice gets assigned to the existing project "Nuvio App" when its alias
  list contains "Nuvio".
- AC5.5 Failure (network, 5xx, invalid output after one repair retry) sets `ai_status = 'failed'` with
  `ai_error`; the UI shows "AI failed · Retry".

### F6. Linking and knowledge graph

**Behavior**

1. Graph data (`graph.ts`): nodes for non-deleted notes, active projects, people with ≥ 2 notes or team
   members, categories, topics with ≥ 3 notes. Edges: note→project, note→person, note→category,
   note→topic, active wikilinks, active AI links.
2. **Hub-and-spoke rule:** notes that share a project, person, category or topic connect through that hub
   node, never through note-to-note edges. A project with 150 notes renders as one hub with 150 spokes.
   Note-to-note edges exist only for wikilinks and AI-related links.
3. **AI links (`link` job):** candidates = union of (a) FTS top 20 for the note's title, topics and key
   terms; (b) the 30 latest notes in the same project; (c) notes sharing ≥ 2 topics. Exclude the note
   itself, private notes, deleted notes and pairs marked `rejected`. Cap at 30 candidates. The fast model
   returns up to 5 related notes with a reason (≤ 12 words) and strength 0–1. Keep strength ≥ 0.5; store
   as `note_links` (`kind = 'ai'`), replacing previous AI links from this note. Links are undirected for
   display.
4. Local mode = BFS from the current note through all edges to depth 1–3 (default 2). Global mode = all.
5. Filters (node types, categories, time window) and interactions per `DESIGN.md` §6.9, §10.1.
6. Links tab: Linked mentions (incoming wikilinks), Related by AI (with reasons), Same project (latest
   10). "Not related" on an AI row sets `status = 'rejected'` and removes the edge.

**AC**

- AC6.1 With the seed dataset (§11.8), opening a Nuvio note shows the Nuvio hub and its notes in Local
  depth 2.
- AC6.2 The graph has no note→note edges other than wikilink/AI kinds (unit test on `graph.ts`).
- AC6.3 Rejecting an AI link removes it and a later `link` job does not re-add it.
- AC6.4 2,000-note synthetic graph pans at ≥ 50 fps (DESIGN §15.9).

### F7. AI command bar (act on the open note)

**Behavior**

1. ⌘J focuses the bar. Suggestion chips: Summarize, Extract tasks, Find related, Rewrite clearer,
   Translate to English/Turkish (opposite of `ai_language`).
2. Submit runs the **note actions agent** (§10.6) with the **smart model**, streaming its text into the
   AIResponseCard.
3. Tool calls become ProposedChange rows. **Auto-apply** (applied immediately, with Undo): append to
   note, create task, create note, link notes, set category/project to an existing value. **Review
   required** (Apply/Discard): replacing the note body or title, creating a new category or project.
4. Every applied action is stored in `ai_actions` with an inverse payload; Undo reverts that action;
   "Undo all" reverts the whole response in reverse order. A body replacement stores a `before_ai_edit`
   version first.
5. Stop (button or Esc while running) cancels the stream; already-applied actions stay (and stay
   undoable).
6. Private notes: the bar is disabled with the tooltip "Private notes aren't sent to AI".

**AC**

- AC7.1 "Extract tasks and assign the design part to @mert" creates the tasks (Mert's on Team board, the
  rest on My tasks), each shown as "Applied" with Undo.
- AC7.2 "Rewrite this more clearly" shows a diff and changes nothing until Apply.
- AC7.3 Undo on a created task deletes it; Undo on an applied body rewrite restores the previous body.
- AC7.4 The agent cannot change a locked category without the user's explicit instruction in the prompt
  (it may, but the change is review-required when the field is locked).

### F8. Ask AI (chat over notes)

**Behavior**

1. Right panel tab. ⌘⇧J opens it with focus. Scope chip: This note · This project · Everything · a
   chosen project · a chosen person. Default: the current project if the open note has one, else
   Everything.
2. Each message runs the **ask agent** (§10.7) with the smart model: it searches and reads notes through
   tools (the code enforces the scope as a filter), then streams an answer in the question's language
   with citations.
3. Citations render as numbered markers and source cards; clicking opens the note.
4. Answer actions: Copy, Save as note (new note with the Q&A, filed by AI), Create task (opens Quick Task
   prefilled in the main window's inline composer).
5. Threads persist per scope (`chat_threads`). "New chat" starts a fresh thread; a small history menu
   lists the last 20 threads of the scope.
6. If nothing relevant is found, the AI says so and suggests a search term; it never invents.

**AC**

- AC8.1 With the seed dataset, "What did we decide about Nuvio pricing?" returns an answer citing the
  seeded pricing decision note.
- AC8.2 With scope = a person, the tools never return notes that are not linked to that person
  (unit test on the scope filter).
- AC8.3 Citation IDs that don't exist or are outside scope are dropped from the rendered answer.

### F9. All notes timeline

**Behavior**

- Per `DESIGN.md` §8.1: day groups, pinned group at the top, sort newest/oldest, filters (category,
  project, person, source, date range), IdentityBar for category distribution.
- Virtualized list; keyboard navigation (↑/↓, Enter, ⌫ to trash).
- Drag a NoteRow onto a sidebar category or project to refile (locks the field).
- New notes from capture slide in at the top live.

**AC**

- AC9.1 10,000 seeded notes scroll at 60 fps and the first paint is ≤ 300 ms after navigation.
- AC9.2 Filters combine with AND and survive switching to a note and back.

### F10. Category, project and person pages

**Behavior**

- Category page: editable name and description (the description guides the AI), color, count, timeline.
- Project page: name, status (active/archived), aliases editor, **Project brief** (AI, smart model,
  §10.8) with Regenerate, timeline filtered to the project, IdentityBar by person. Menu: Rename, Merge
  into… (moves all notes, adds the old name to the target's aliases, deletes the old project), Archive.
- Person page: avatar, name, role, team-member switch, tabs Notes (notes linked to the person) and Tasks
  (their tasks, grouped by status). "Ask AI about {name}" opens Ask AI with person scope.
- Sidebar context menus offer Rename, Change color, Archive (and Merge for projects).

**AC**

- AC10.1 Merging project A into B leaves no note on A, adds A's name to B's aliases, and future notes
  mentioning A's name file under B.
- AC10.2 The brief regenerates automatically after 3 new classified notes in the project and on demand.

### F11. My tasks board

**Behavior**

- Columns To do · In progress · Blocked · Done; drag and drop between and within columns (dnd-kit),
  keyboard moves (`DESIGN.md` §12). Positions use fractional indexing within `(assignee = me, status)`.
- QuickAddTask at the top of each column uses the F2 grammar (an `@teammate` token moves the new task to
  the Team board and shows a toast "Added to Ayşe's tasks").
- Done column shows tasks completed in the last 7 days; "Show N older" reveals the rest.
- Filters: project, due (Overdue, Today, This week). View toggle Board | List.
- Card click opens TaskDetailSheet: editable title, status, assignee, due, priority, project, source
  note, description (markdown), updates thread (comments + automatic entries for status, assignee, due
  and priority changes).
- Changing status to Done sets `completed_at`; moving out of Done clears it.

**AC**

- AC11.1 Reordering survives restart.
- AC11.2 Setting an assignee on a personal task moves it to the Team board immediately.
- AC11.3 Every status change writes a `task_updates` row.

### F12. Team board and people

**Behavior**

- Shows only tasks with `assignee_id` pointing to a team member.
- "By status": the four columns; cards show assignee avatars. "By person": one column per team member
  ordered by name, each with PersonColumnHeader stats (open, blocked, overdue) and cards sorted by
  status (in progress, blocked, to do, then done collapsed) then due date.
- Person filter chips (multi-select) apply to both groupings.
- Follow-up signals: **overdue** (due date before today, not done) and **stale** (in progress or blocked
  with no update for ≥ 7 days; `last_activity_at`). Stale cards show a warning status chip "Stale 9d".
- Card quick actions on hover: change status (menu), Log update (inline composer adding a comment).
- Reassigning to Me moves the task to My tasks.
- Team management in Settings › Team: add, edit (name, handle, role, color), mark as team member or not,
  archive. A person with open tasks cannot be archived until the tasks are reassigned (dialog explains).

**AC**

- AC12.1 Invariant: the Team board query never returns `assignee_id IS NULL`; My tasks never returns
  `assignee_id IS NOT NULL` (unit tests).
- AC12.2 A task in progress for 8 days without updates shows "Stale 8d"; logging an update clears it.
- AC12.3 By person mode shows a column for a team member with zero tasks (empty drop zone), so tasks can
  be dragged onto them to reassign.

### F13. Search and command palette

**Behavior**

- ⌘K or `/` (when not typing in a field) opens the palette (`DESIGN.md` §6.15). Sidebar SearchField opens
  it too.
- Results: Notes (FTS5, prefix matching per token, AND, quoted phrases, ranked by bm25 with title weight
  10, topics 4, people 3, body 1, then recency), Tasks (title LIKE), Projects & people, Commands (New
  note, New task, Go to All notes/My tasks/Team/Graph, Toggle sidebar, Toggle right panel, Settings,
  Re-organize this note, Export note).
- Text normalization for search (§10.10) so `isik` finds `ışık` and `Istanbul` finds `İstanbul`.
- Snippets are computed from the original text around the first match, with matches highlighted.

**AC**

- AC13.1 Search over 10,000 notes returns in ≤ 50 ms (DB time).
- AC13.2 Turkish normalization tests pass (`ı/i/İ/I`, `ş/s`, `ğ/g`, `ç/c`, `ö/o`, `ü/u`).

### F14. Settings

Per `DESIGN.md` §8.7.

- **General:** launch at login (autostart plugin), show in menu bar, default view.
- **Shortcuts:** recorders for Quick note and Quick task (validate: needs at least one of ⌃ ⌥ ⌘ plus a
  key; on registration failure show "This shortcut is used by another app") and for every in-app ⌘
  shortcut in §13 (validate: needs ⌘; not a reserved system/editor key; not used by another action or a
  global shortcut; the error names the conflict). Per-row reset, "Reset all shortcuts", and a read-only
  list of the built-in keys. In-app overrides are stored in `settings.shortcuts.app`; the menu bar menu
  shows the current global shortcuts.
- **AI:** API key (Keychain), Test (calls `GET /v1/models`; shows OK or the error), fast and smart model
  selects (from `/v1/models`), auto-organize switch, usage this month (tokens in/out by feature, from
  `ai_usage`), filing accuracy (KR2).
- **Categories:** reorder, rename, color, description, archive (archiving reassigns its notes to
  "Uncategorized" = `category_id NULL`, which re-queues them for classification).
- **Team:** F12.
- **Wispr Flow:** F16 (connection status, on/off, per-app inclusion, import of earlier dictations).
- **Data:** DB path + Reveal in Finder, last backup + Back up now, Export all as Markdown.

### F15. App lifecycle, menu bar, login item

- Single instance (single-instance plugin): a second launch focuses the existing app.
- Launch at login on by default after onboarding (user can turn it off).
- Closing the main window hides it; the AI queue keeps running while the app runs (§11.5 risk note).
- Menu bar menu per `DESIGN.md` §8.8.

### F16. Wispr Flow dictations

Wispr Flow has no dictation API or webhook; its desktop app keeps every dictation in a local SQLite file
(`~/Library/Application Support/Wispr Flow/flow.sqlite`, table `History`). Basquiat reads that file
read-only and turns dictations into notes. Dictation into the open capture panel still works as before (AC1.5).

**Behavior**

1. Settings › Wispr Flow: connection status ("Connected · last dictation N min ago", "Wispr Flow not found",
   or "Can't read Wispr Flow history. It may have been updated." with the error), a switch "Save every
   dictation as a note" (off by default; `settings.wispr.enabled`), and the apps found in the history with
   their dictation counts, each included by default (`settings.wispr.excludedApps`: bundle ids, `''` = no app
   recorded).
2. Turning the switch on stores `settings.wispr.since = now`. While it is on, the main window polls the history
   every 5 s and imports every **finished** dictation made since then, oldest first: status `formatted` with
   non-empty `formattedText` (that text), or status `raw_transcript` with non-empty `asrText` at least 10 min old
   (Wispr gave up formatting it; that text). Dismissed, empty, failed, in-progress and archived rows are
   skipped, as are dictations into Basquiat itself (`com.ogulcan.basquiat`, legacy `com.ogulcan.notetaker`),
   which are already notes. Each poll re-reads from 2 h before the newest import, because Wispr finishes rows
   in place.
3. Each dictation becomes a note: `source = 'import'`, `source_detail = 'wispr'`, `created_at` = dictation
   time (`updated_at` = now), empty AI-owned title, body = the dictated text as literal Markdown (headings,
   lists, `#tags`, `@mentions` and `[[links]]` are escaped so they stay text), classify queued like a capture
   save. The note and its `wispr_imports` ledger row are written in one batch.
4. The ledger is never pruned: a dictation whose note was trashed or purged is never imported again.
5. "Import N earlier dictations" (shown while on, N = finished dictations from included apps dictated before
   `since` and not yet imported) asks for confirmation (each becomes a note the AI titles and files with the
   user's API key), then imports them with progress.
6. Library › Dictations (`/dictations`) lists Wispr notes; they also appear in All notes. The note header shows
   `Mic` and "Dictation · {app name}" (app name resolved from the bundle id via Spotlight, else a readable
   form of the id).
7. Read failures show in Settings only; polling never toasts.

**AC**

- AC16.1 With the switch on, a finished dictation appears as a note in Dictations within 10 s, dated at the
  dictation time, and is classified like a capture.
- AC16.2 Dictations made before turning it on, into excluded apps, into Basquiat, or still unfinished are
  not imported automatically; a raw transcript Wispr never formats is imported after 10 min.
- AC16.3 Trashing or purging a dictation note never brings it back.
- AC16.4 Dictated `# heading`, `- item`, `#tag`, `@handle` and `[[Title]]` stay literal text.
- AC16.5 A Wispr history without the expected columns shows the "Can't read" status and imports nothing.

### F17. Data safety and export

- Daily backup: on launch and every 24 h while running, `VACUUM INTO` a file
  `backups/basquiat-YYYYMMDD-HHmm.db` next to the DB; keep the latest 7.
- Export one note: save dialog, Markdown with YAML front matter (`title`, `created`, `updated`,
  `category`, `project`, `people`, `topics`); the note's images are copied to `attachments/` next to the file.
- Export all: choose a folder; writes `<Category>/<YYYY-MM-DD> <title>.md` (sanitized names, duplicate
  suffixes ` (2)`), skipping trash; every referenced image is copied to `<folder>/attachments/` and image
  links are rewritten to `../attachments/<name>`.
- Images are files beside the database, not in it: the daily backup does not include them (Time Machine
  covers the folder).

### F18. Onboarding

Per `DESIGN.md` §7.5: Welcome → Shortcuts (live test) → AI key (skippable) → Team (skippable). On
finish: seed the 5 default categories (§9.2), enable launch at login, open All notes with an EmptyState.
Onboarding shows once (`settings.onboarding.done`).

## 9. Data model

SQLite, one file at `~/Library/Application Support/com.ogulcan.basquiat/basquiat.db`. WAL mode,
`foreign_keys = ON`. IDs are ULIDs (text, time-sortable). Timestamps are integer milliseconds since the
Unix epoch (UTC). Date-only values (`due_date`) are `YYYY-MM-DD` in local time. Booleans are `0/1`.
JSON columns hold JSON text. Migrations are numbered SQL files run by the TypeScript migrator using
`PRAGMA user_version` (§11.4).

### 9.1 Schema (`src/data/migrations/001_init.sql`)

```sql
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

CREATE TABLE wispr_imports (                            -- 003_wispr.sql (F16); rows are never deleted
  entry_id     TEXT PRIMARY KEY,                       -- Wispr History.transcriptEntityId
  note_id      TEXT REFERENCES notes(id) ON DELETE SET NULL,
  app          TEXT,                                   -- macOS bundle id; NULL = unknown
  app_name     TEXT,
  dictated_at  INTEGER NOT NULL,
  imported_at  INTEGER NOT NULL
);
CREATE INDEX idx_wispr_imports_note     ON wispr_imports(note_id);
CREATE INDEX idx_wispr_imports_dictated ON wispr_imports(dictated_at);
CREATE INDEX idx_notes_source_detail    ON notes(source_detail) WHERE source_detail IS NOT NULL;

CREATE VIRTUAL TABLE notes_fts USING fts5(
  note_id UNINDEXED,
  title, body, topics, people,                           -- all stored normalized (§10.10)
  tokenize = 'unicode61 remove_diacritics 2'
);
```

The FTS row is written by the notes repository inside the same batch as the note write (delete + insert
by `note_id`), not by triggers, because `topics` and `people` come from joins.

### 9.2 Seed data (on onboarding finish)

| Category | Color | Description (sent to the AI) |
|---|---|---|
| Work | violet | My job: projects, meetings, decisions, plans, stakeholders, product and engineering topics. |
| Personal | emerald | Life outside work: health, family, home, money, errands, travel, feelings. |
| Ideas | tangerine | Raw ideas, product thoughts and things to explore later. |
| Team & People | fuchsia | Managing my team: 1:1s, feedback, hiring, performance, growth, team health. |
| Learning | azure | Things I read, watched or learned: books, articles, courses, talks. |

### 9.3 Invariants

1. A task with `assignee_id IS NULL` belongs to the user; otherwise to that person (who must have
   `is_team_member = 1` at assignment time).
2. Fields with `*_source = 'user'` are never written by AI jobs.
3. Private notes (`ai_excluded = 1`) never appear in any AI payload: not as the subject, not as a link
   candidate, not in Ask AI tool results, not in project briefs.
4. Deleted notes (`deleted_at IS NOT NULL`) appear only in Trash.
5. Every write that changes a table emits a `db://changed` event (§11.6) after the commit.

## 10. AI system

### 10.1 Provider and models

- Provider: Anthropic Messages API via `@anthropic-ai/sdk` from the webview
  (`dangerouslyAllowBrowser: true`; the SDK adds the direct-browser-access header). CSP `connect-src`
  allows `https://api.anthropic.com`. The API key comes from the Keychain through a Rust command at
  startup and lives only in memory.
- Two model roles, chosen in Settings from `GET /v1/models`:
  - **Fast** (classify, link): default = newest model whose id contains `haiku`.
  - **Smart** (note actions, ask, project brief): default = newest model whose id contains `sonnet`.
  - If the listing fails, fall back to the aliases `claude-haiku-4-5` and `claude-sonnet-4-5`.
- All calls go through one `AiClient` interface (`src/ai/client.ts`) so tests can inject a fake.

### 10.2 Job queue

- Table `ai_jobs`; worker runs in the **main window** process (the capture window never runs AI).
- Concurrency 2. Order: `classify` before `link` before `project_brief`, then oldest first.
- Wake-ups: app start, `db://changed` events touching `ai_jobs`, network `online` event, every 30 s.
- Retries: network/5xx/529 → backoff `5 s · 2^attempts` up to 5 attempts, then `failed`. 429 → wait
  `retry-after`. 401/403 → pause the whole queue, set a global "API key invalid" banner.
- Offline (`navigator.onLine === false` or fetch TypeError) → pause; resume on `online`.
- On startup, jobs stuck in `running` older than 2 minutes go back to `queued`.
- Every response's `usage` is written to `ai_usage`.
- Settings › AI "Auto-organize new notes" off → classify jobs are not enqueued automatically (manual
  Re-organize still works).

### 10.3 Classify contract

Request (fast model, `temperature` 0.2, `max_tokens` 1200):

- **System prompt** (cached with `cache_control: {type: "ephemeral"}` together with the context block):
  role ("You organize a manager's personal notes"), rules (use existing categories and projects when
  they fit; propose new ones rarely; summaries in the note's language; never invent facts; topics are
  1–3 lowercase words, reuse existing topics when equivalent), today's date and time zone.
- **Context block:** categories (id, name, description), active projects (id, name, aliases,
  description, 3 most frequent topics), people (id, name, handle, team member), the 200 most used topics.
- **User message:** the note (title + body, truncated to 12,000 characters with a "[truncated]" marker).
- **Forced tool:** `tool_choice: {type: "tool", name: "file_note"}` with this input schema (validated with
  zod on receipt; on validation failure, one repair retry sending the zod error back; then fail):

```json
{
  "type": "object",
  "required": ["title", "language", "category", "project", "people", "topics", "summary", "key_points", "action_items"],
  "properties": {
    "title":    { "type": "string", "maxLength": 80, "description": "Short title in the note's language, no trailing period" },
    "language": { "type": "string", "description": "BCP-47 code of the note's main language" },
    "category": {
      "type": "object",
      "required": ["existing_id", "confidence"],
      "properties": {
        "existing_id":  { "type": ["string", "null"], "description": "Best existing category id; null only when proposing a new one" },
        "new_name":     { "type": "string", "maxLength": 32 },
        "fallback_id":  { "type": "string", "description": "Existing category to use if the new one is not created" },
        "confidence":   { "type": "number", "minimum": 0, "maximum": 1 }
      }
    },
    "project": {
      "type": ["object", "null"],
      "required": ["confidence"],
      "properties": {
        "existing_id":     { "type": ["string", "null"] },
        "new_name":        { "type": "string", "maxLength": 48 },
        "new_description": { "type": "string", "maxLength": 200 },
        "confidence":      { "type": "number", "minimum": 0, "maximum": 1 }
      }
    },
    "people": {
      "type": "array", "maxItems": 12,
      "items": { "type": "object", "required": ["name"], "properties": {
        "existing_id": { "type": ["string", "null"] },
        "name": { "type": "string" } } }
    },
    "topics":     { "type": "array", "items": { "type": "string" }, "minItems": 0, "maxItems": 5 },
    "summary":    { "type": "string", "maxLength": 400, "description": "1–2 sentences" },
    "key_points": { "type": "array", "items": { "type": "string" }, "maxItems": 6 },
    "insight":    { "type": ["string", "null"], "maxLength": 400, "description": "Optional non-obvious observation; null when nothing useful" },
    "action_items": {
      "type": "array", "maxItems": 8,
      "items": { "type": "object", "required": ["title"], "properties": {
        "title":         { "type": "string", "maxLength": 120 },
        "assignee_name": { "type": ["string", "null"] },
        "due_date":      { "type": ["string", "null"], "description": "YYYY-MM-DD if the note states a date" } } }
    }
  }
}
```

Post-processing rules are in F5. People matching: `existing_id` if given and valid, else
case/diacritic-insensitive match on name or handle, else create.

### 10.4 Link contract

Fast model, forced tool `relate_notes`:

```json
{
  "type": "object", "required": ["related"],
  "properties": { "related": { "type": "array", "maxItems": 5, "items": {
    "type": "object", "required": ["note_id", "strength", "reason"],
    "properties": {
      "note_id":  { "type": "string" },
      "strength": { "type": "number", "minimum": 0, "maximum": 1 },
      "reason":   { "type": "string", "maxLength": 90, "description": "≤ 12 words, the note's language" } } } } }
}
```

Input: the subject note's title, summary, topics, project, people; candidates as `id · date · title ·
summary (≤ 300 chars)`. IDs not in the candidate list are dropped.

### 10.5 Graph scale rule

Hubs (project, person, category, topic) carry shared context; AI note-to-note links are capped at 5 per
note. This bounds edges to roughly `notes × (hubs per note + 5)` instead of `notes²`.

### 10.6 Note actions agent (AI command bar)

**10.6.1 Context:** system prompt (role: "You help the user work on one note in their notes app. Prefer
doing over explaining. Use tools to make changes. Ask nothing; if the request is ambiguous, do the most
reasonable thing and say what you did."), today's date, the note (id, title, body ≤ 20,000 chars,
category, project, people, language), categories, active projects, team members (name, handle).

**10.6.2 Tools** (strict JSON schemas in `src/ai/actions/tools.ts`):

| Tool | Input | Policy |
|---|---|---|
| `search_notes` | `{query, project?, person?, from?, to?, limit≤10}` | read-only |
| `get_notes` | `{ids: string[] ≤ 5}` | read-only |
| `append_to_note` | `{markdown}` | auto-apply |
| `replace_note` | `{title?, body_md?}` | review |
| `set_filing` | `{category?: name, project?: name or null}` | auto-apply for existing values on unlocked fields; review if it creates a new category/project or touches a locked field |
| `create_task` | `{title, assignee_handle?, due_date?, priority?, body_md?}` | auto-apply; `source_note_id` = this note; `created_via = 'ai'` |
| `create_note` | `{title, body_md, category?, project?}` | auto-apply; `source = 'ai'` |
| `link_notes` | `{target_note_id, reason}` | auto-apply; `kind = 'manual'` |

Loop: up to 8 tool rounds, then the model must answer. Text and tool rows stream into the card in order.
Unknown handles in `create_task` → the action becomes review-required with "Add {name} to team?".

**10.6.3 Undo recipes** (`ai_actions.inverse`):

| Tool | Inverse |
|---|---|
| append_to_note / replace_note | `{restore_version_id}` (version stored before applying) |
| set_filing | `{category_id, category_source, project_id, project_source}` previous values |
| create_task | `{delete_task_id}` |
| create_note | `{trash_note_id}` |
| link_notes | `{delete_link_id}` |

Undo fails gracefully if the target changed since (e.g., the task was edited): show a toast "Can't undo:
the task was changed after AI created it" and keep the action applied.

### 10.7 Ask agent (Ask AI)

- System prompt: answer only from the user's notes and tasks; cite every claim right after the sentence
  with `[[cite:note:ID]]` or `[[cite:task:ID]]`; project briefs are derived data and are never cited
  (the agent cites the notes in `project_overview.timeline`, which carry note ids); answer in the
  question's language; if nothing relevant is found, say so and suggest what to search; today's date and
  time zone; the active scope description. *(Builder call: tasks are citable, briefs are not.)*
- Tools:

| Tool | Input | Returns |
|---|---|---|
| `search_notes` | `{query, project?, person?, category?, from?, to?, limit ≤ 20}` | `[{id, title, date, category, project, people, snippet, summary}]` |
| `get_notes` | `{ids ≤ 8}` | `[{id, title, date, category, project, people, body (≤ 6,000 chars)}]` |
| `list_tasks` | `{assignee?: "me" or handle, status?, project?, due_before?}` | `[{id, title, status, assignee, due_date, project, last_update}]` |
| `project_overview` | `{project}` | `{brief_md, note_count, people, timeline: [{note_id, date, title, summary}] (≤ 100, chronological)}` |
| `list_entities` | `{kind: "projects" or "people" or "categories"}` | names and ids |

- **Scope enforcement in code:** the tool layer adds the scope filter to every query (project, person or
  note neighborhood = the note + its Local depth-2 neighbors). Private and deleted notes are always
  excluded.
- Up to 8 tool rounds. The UI shows each tool step as a progress line (`DESIGN.md` §6.10).
- Citations: after streaming, replace `[[cite:<kind>:ID]]` markers with numbered markers in
  first-appearance order; drop IDs not returned by tools in this turn; store the ordered list as
  `[{"kind":"note"|"task","id":"…"}]` in `chat_messages.citations`. Task citations open the
  TaskDetailSheet.
- Conversation context: the last 10 messages of the thread are sent (older ones summarized into one
  system line when the thread grows past 10).

### 10.8 Project brief

Smart model, plain markdown output with exactly these headings: `## Current state`, `## Key decisions`
(dated bullets), `## Open questions`, `## People`. Input: project name, description, aliases, and up to
200 most recent notes as `date · title · summary`. Stored in `projects.brief_md` with
`brief_updated_at` and `brief_note_count`.

### 10.9 Privacy

- Private notes: the user toggles "Private from AI" per note (v1 has no per-category privacy).
  Private notes have `ai_status = 'skipped'`, no AI fields, and are excluded per invariant 3.
- Turning Private on for a note that AI already processed: clear its AI outputs (summary, key points,
  insight, AI topics, `note_people` rows with `source = 'ai'`, AI links, open action items), keep its
  filing as user-owned values (`*_source = 'user'`), cancel its queued jobs, and reset its project's
  `brief_note_count` to 0 so the brief regenerates without it on the next trigger. Past chat messages
  are not rewritten. Turning Private off sets `ai_status = 'queued'` and enqueues classify.
  *(Builder call.)*
- Nothing else leaves the Mac: no analytics, crash reporting or update pings in v1.
- Onboarding step 3 states in one sentence what is sent to Anthropic and that private notes are never sent.

### 10.10 Text normalization (search and matching)

`normalizeForSearch(text)`:

1. Map `İ → i`, `I → ı`, then lowercase with `toLocaleLowerCase('tr')`.
2. Map `ı → i`.
3. NFD decompose and strip combining marks (`ş→s`, `ğ→g`, `ç→c`, `ö→o`, `ü→u`, `â→a`).
4. Collapse whitespace.

Used for FTS columns (indexing) and queries, people/project matching, and handle generation (handles also
replace spaces with `.` and drop characters outside `[a-z0-9._-]`).

### 10.11 Cost controls

- Fast model for high-volume jobs; smart model only on explicit user actions and briefs.
- Prompt caching of the system + context block.
- Truncation limits as above; no re-classification on small edits (F5 trigger rules).
- Usage visible in Settings › AI.

## 11. Technical architecture

### 11.1 Stack

| Layer | Choice |
|---|---|
| Shell | Tauri 2 (Rust stable, macOS 13+), bundle id `com.ogulcan.basquiat`, product name `Basquiat` |
| Rust crates | `tauri` (features `macos-private-api`, `tray-icon`), `rusqlite` (feature `bundled`, provides FTS5), `keyring` (feature `apple-native`), `serde`, `serde_json`, `tauri-plugin-global-shortcut`, `tauri-plugin-autostart`, `tauri-plugin-single-instance`, `tauri-plugin-window-state`, `tauri-plugin-dialog`, `tauri-plugin-opener` |
| UI | React 19, TypeScript (strict), Vite, Tailwind CSS v4 |
| UI primitives | Radix UI (Dialog, DropdownMenu, Popover, Tooltip, Switch), `cmdk` (palette), `motion` (layout/enter animations), `lucide-react` |
| Editor | TipTap 3 (`@tiptap/react`, `@tiptap/starter-kit`, `@tiptap/extension-mention`, `@tiptap/suggestion`, `@tiptap/extensions` (Placeholder), `@tiptap/extension-list` (TaskList/TaskItem), `@tiptap/markdown`) |
| Data access | Own `Db` interface (§11.3), TanStack Query for caching with table-based invalidation |
| Routing | React Router v8 (hash router) |
| Kanban | `@dnd-kit/core`, `@dnd-kit/sortable`, `fractional-indexing` |
| Graph | `react-force-graph-2d` |
| Lists | `@tanstack/react-virtual` |
| Parsing | `chrono-node`, own Turkish date table |
| IDs, hashing | `ulid`, Web Crypto SHA-256 |
| Validation | `zod` (AI outputs, settings) |
| AI | `@anthropic-ai/sdk` |
| Fonts | `@fontsource-variable/dm-sans`, `@fontsource/dm-mono` |
| Tests | Vitest (+ `better-sqlite3` driver), Playwright (web dev mode smoke tests) |
| Package manager | pnpm |

### 11.2 Process and window model

```mermaid
flowchart LR
  subgraph Rust["Rust core (single process)"]
    SC[Global shortcuts] --> WM[Window manager]
    TR[Tray menu] --> WM
    DB[(SQLite via rusqlite<br/>1 connection, WAL)]
    KC[Keychain]
  end
  subgraph Main["Main window webview"]
    UI[React app] --> REPO[Repositories]
    Q[AI job worker] --> REPO
    Q --> API[(Anthropic API)]
    UI --> API
  end
  subgraph Cap["Capture window webview"]
    CUI[Capture panel] --> CREPO[Repositories]
  end
  REPO -- invoke db_* --> DB
  CREPO -- invoke db_* --> DB
  WM -- capture://open --> CUI
  REPO -- emit db://changed --> CUI
  CREPO -- emit db://changed --> UI
  UI -- invoke get_api_key --> KC
```

- Both webviews talk to the one Rust-owned SQLite connection through commands, so writes are serialized
  and transactions are reliable.
- The main window runs migrations on start; the capture window is created only after the main window
  reports `app://ready`.

### 11.3 Rust commands and the `Db` interface

**Commands (Rust, `src-tauri/src/`):**

| Command | Signature (JSON) | Notes |
|---|---|---|
| `db_select` | `{sql, params: Value[]} → object[]` | Rows as `{column: value}`; integers as numbers, NULL as null |
| `db_execute` | `{sql, params} → {changes, last_insert_rowid}` | |
| `db_batch` | `{statements: [{sql, params}]} → void` | One transaction; rolls back on any error |
| `get_api_key` / `set_api_key` / `delete_api_key` | `→ string or null` / `{key}` / — | Keychain service `com.ogulcan.basquiat`, account `anthropic` |
| `update_shortcuts` | `{quick_note, quick_task}` (accelerator strings like `Control+Alt+N`) `→ {ok} or {error, which}` | Unregisters old, registers new, rolls back on failure |
| `show_capture` | `{mode: "note" or "task"}` | Positions on the cursor's monitor, shows, focuses, emits `capture://open` |
| `hide_capture` | `{restore_focus: boolean}` | Hides; if `restore_focus` and the main window wasn't frontmost, hides the app |
| `show_main` | `{route?}` | Shows and focuses the main window; emits `main://navigate` |
| `db_path` | `→ string` | For Settings › Data and backups |
| `wispr_status` | `→ {state: "ok" or "not_found" or "error", path, error, appVersion, lastDictationAt}` | Opens Wispr Flow's `flow.sqlite` read-only (`query_only`) and checks the required `History` columns; an `error` starting `schema:` means Wispr changed its format |
| `wispr_read` | `{sinceMs} → entries[]` | Rows dictated at or after `sinceMs`, oldest first: id, status, formattedText, asrText, app, appName, dictatedAt, numWords, isArchived. Never selects the audio/screenshot BLOBs. App names are cached per bundle id |
| `attachments_dir` | `→ string` | `<app data>/attachments`; the webview shows files through the asset protocol (`convertFileSrc`), scope `$APPDATA/attachments/*`, CSP `img-src … asset: http://asset.localhost` |
| `attachment_write` | raw IPC body (image bytes) + header `x-attachment-id: <ULID>` `→ name` | Extension from magic bytes (png, jpg, gif, webp), ≤ 25 MB, created with `create_new` (never overwrites) |
| `attachment_import` | `{id, path} → name` | Same checks for a file picked in the open dialog |
| `attachments_list` / `attachments_remove` | `→ [{name, modifiedAt}]` / `{names}` | Only bare `<id>.<ext>` names; regular files only |
| `attachments_copy` | `{dir, names} → names copied` | Copies into `<dir>/attachments/` for export; missing files skipped; refuses symlinked targets |

Params use `?` positional placeholders. Allowed param types: string, number, boolean (stored as 0/1),
null.

**TypeScript (`src/data/db.ts`):**

```ts
export type SqlValue = string | number | boolean | null;
export interface Statement { sql: string; params?: SqlValue[] }
export interface Db {
  select<T>(sql: string, params?: SqlValue[]): Promise<T[]>;
  execute(sql: string, params?: SqlValue[]): Promise<{ changes: number; lastInsertRowid: number }>;
  batch(statements: Statement[]): Promise<void>; // atomic
}
```

Drivers: `TauriDb` (invokes the commands), `WebDb` (browser dev mode, `@sqlite.org/sqlite-wasm` in-memory
with the seed dataset, §11.8), `NodeDb` (tests, `better-sqlite3`). Repositories depend only on `Db`.

### 11.4 Migrations

`src/data/migrate.ts` reads `PRAGMA user_version`, runs each `NNN_name.sql` with a higher number in a
`db_batch`, then sets `user_version`. Migrations are imported as raw strings (`?raw`) so all drivers use
the same files. PRAGMAs `journal_mode = WAL` and `foreign_keys = ON` are set by the Rust connection
on open (and by the test/web drivers on creation).

### 11.5 Background behavior and risks

- The main window is hidden, never destroyed, so the job worker keeps running. **Risk:** WKWebView may
  throttle timers in hidden windows (App Nap). Mitigation: the worker also wakes on `db://changed`
  events and on window show; a spike verifies that a capture made while the main window is hidden gets
  classified within 15 s. If not, the Rust side calls `NSProcessInfo.beginActivity` with
  `NSActivityUserInitiatedAllowingIdleSystemSleep` while jobs are queued.
- **Risk:** the capture window may not appear over full-screen apps with a normal `NSWindow`. Spike: if
  it doesn't, convert the capture window to an `NSPanel` (`tauri-nspanel` crate) with
  `NSWindowCollectionBehaviorCanJoinAllSpaces | FullScreenAuxiliary`.

### 11.6 Cross-window events

| Event | Payload | Emitter → listener |
|---|---|---|
| `db://changed` | `{tables: string[], ids?: string[]}` | Any repository write → all windows (TanStack Query invalidates queries tagged with those tables) |
| `capture://open` | `{mode}` | Rust → capture window |
| `main://navigate` | `{route}` | Rust/capture → main |
| `app://ready` | — | Main → Rust (creates the capture window) |
| `settings://changed` | `{keys: string[]}` | Settings UI → all windows |

In web dev mode the same events go through `BroadcastChannel('basquiat')`. All platform calls go through
`src/platform/` so features never import `@tauri-apps/*` directly.

### 11.7 Folder layout

```
basquiat/
├─ DESIGN.md · PRODUCT.md · README.md
├─ package.json · pnpm-lock.yaml · tsconfig.json · vite.config.ts · vitest.config.ts · playwright.config.ts
├─ index.html                     # main window
├─ capture.html                   # quick capture window
├─ src-tauri/
│  ├─ Cargo.toml · tauri.conf.json · capabilities/default.json · icons/
│  └─ src/ main.rs · lib.rs · db.rs · keychain.rs · shortcuts.rs · windows.rs · tray.rs · wispr.rs · attachments.rs
├─ src/
│  ├─ design/      tokens.css · primitives/*.tsx · index.ts
│  ├─ platform/    index.ts (commands, events, window, keychain, dialogs; web fallbacks)
│  ├─ data/        db.ts · drivers/{tauri,web,node}.ts · migrate.ts · migrations/*.sql · repos/*.ts · queries.ts · normalize.ts · backup.ts · export.ts
│  ├─ ai/          client.ts · models.ts · queue.ts · classify.ts · link.ts · brief.ts · schemas.ts · prompts/*.ts · actions/{agent,tools,undo}.ts · ask/{agent,tools,citations}.ts
│  ├─ lib/         parseTask.ts · trDates.ts · dates.ts · ids.ts · position.ts · hash.ts · markdown.ts
│  ├─ app/         main.tsx · App.tsx · routes.tsx · layout/{Sidebar,HeaderBar,RightPanel,ResizeHandle}.tsx · shortcuts.ts
│  ├─ capture/     main.tsx · CapturePanel.tsx · NoteMode.tsx · TaskMode.tsx
│  ├─ features/    notes/ · editor/ · tasks/ · team/ · graph/ · ask/ · links/ · palette/ · settings/ · onboarding/ · trash/ · wispr/
│  └─ dev/         seed.ts (deterministic demo + synthetic scale data)
└─ e2e/            *.spec.ts (Playwright, web mode)
```

### 11.8 Dev modes and seed data

- `pnpm tauri dev`: the real app.
- `pnpm dev:web`: Vite only, `WebDb` driver with the seed dataset, platform layer fallbacks (capture panel
  route at `/capture.html`, shortcuts simulated by buttons in a dev toolbar). Used for fast UI work,
  screenshots and Playwright.
- `src/dev/seed.ts` (deterministic, seeded RNG): categories (§9.2); projects Nuvio (with alias "Nuvio
  App"), Atlas Migration, Hiring Q1; team Ayşe Kaya (@ayse), Mert Can (@mert), Deniz Yılmaz (@deniz),
  Elif Şahin (@elif); 300 notes over 120 days in Turkish and English with mentions, wikilinks and
  pre-filled AI fields, including one note "Nuvio pricing sync" stating a pricing decision; 40 tasks
  across both boards including overdue and stale ones. `seed({ scale: 2000 })` adds synthetic notes for
  performance tests.

### 11.9 Performance budgets

| Metric | Budget |
|---|---|
| Shortcut → capture panel focused | ≤ 150 ms p95 |
| Main window cold start to interactive (5,000 notes) | ≤ 1.5 s |
| Note open | ≤ 100 ms |
| FTS search (10,000 notes) | ≤ 50 ms DB time |
| Timeline scroll (10,000 notes) | 60 fps |
| Graph pan (2,000 notes) | ≥ 50 fps |
| Classify after capture (online) | ≤ 10 s p50 |
| Idle memory (both windows) | ≤ 300 MB |

### 11.10 Testing strategy

- **Unit (Vitest):** task grammar and Turkish dates; normalization; markdown round-trip; wikilink
  resolution and rename rewrite; fractional positions; repositories against `NodeDb` with real
  migrations; board invariants (KR4); classify post-processing with a fake `AiClient` (locks, category
  cap, project alias match); link candidate selection; ask tool scope filters; citation parsing; undo
  recipes; job queue state machine with a fake clock (retry, backoff, 401 pause, stuck-job recovery).
- **E2E smoke (Playwright, `dev:web`):** create note via the capture route → appears in All notes;
  quick task with `@ayse` → appears on Team board only; drag a card between columns → order persists
  after reload; graph tab renders nodes.
- **Manual (real app):** AC1.1, AC1.4, AC1.5, full-screen capture, launch at login, backups.
- One optional live AI smoke test runs only when `ANTHROPIC_API_KEY` is set.

## 12. Approaches considered

| Decision | Options | Choice and reason |
|---|---|---|
| App platform | **Tauri 2** · SwiftUI · Electron | Tauri: native Mac app around 10 MB with global shortcuts, tray and translucent windows; the design language and graph are easiest in CSS/canvas. SwiftUI needs full Xcode (not installed) and makes this web-like design and graph harder. Electron is ~150 MB and heavier on RAM. *(User picked Tauri.)* |
| Team model | **Private** · shared with sync | Private: team members are records; no backend; v1 in days, not weeks. The schema keeps ULIDs and `updated_at` for later sync. *(User picked private.)* |
| AI provider | **Claude API** · OpenAI · local Ollama | Claude: best Turkish quality, tool use for actions, prompt caching. Ollama keeps data local but is slower and weaker. *(User picked Claude.)* |
| UI language | **English** · Turkish | English UI like the references; content and AI output stay in the note's language. *(User picked English.)* |
| Storage access | **Own rusqlite commands** · `tauri-plugin-sql` · Markdown files on disk | The SQL plugin uses a connection pool, so a transaction spread over several calls can land on different connections. One Rust-owned connection makes `db_batch` atomic and serializes both windows. Markdown files make queries, FTS and graph building slow and invite sync conflicts; Markdown export covers portability. |
| Linking | **Hubs + FTS candidates + LLM judgment** · embeddings · LLM over all pairs | Hubs give the "150 notes around project X" cluster for free; the LLM judges ≤ 30 candidates. Embeddings would need a second provider or a local model (later). All-pairs is quadratic in cost. |
| Editor | **TipTap** · Lexical · CodeMirror | TipTap has mentions, suggestion menus and Markdown round-trip; it renders rich text that matches the design. CodeMirror shows raw Markdown, which doesn't fit the look. |

## 13. Keyboard map

| Scope | Shortcut | Action |
|---|---|---|
| Global (system-wide) | ⌃⌥N | Quick note |
| Global | ⌃⌥T | Quick task |
| App | ⌘N | New note in main window |
| App | ⌘K or `/` | Command palette |
| App | ⌘1 / ⌘2 / ⌘3 / ⌘4 | All notes / My tasks / Team / Graph |
| App | ⌘\ | Toggle sidebar rail |
| App | ⌘. | Toggle right panel |
| App | ⌘[ / ⌘] | Back / forward |
| App | ⌘, | Settings |
| Note | ⌘J | Focus AI command bar |
| Note | ⌘⇧J | Open Ask AI |
| Note | ⌘F | Find in note |
| Note | ⌘⇧P | Pin / unpin |
| Lists | ↑ ↓ · ↵ · ⌫ | Move · open · trash |
| Boards | ↑ ↓ ← → · Space · Esc | Move focus · pick up/drop · cancel |
| Capture | Tab · ⌘↵ (note) / ↵ (task) · ⌘⇧L · Esc | Switch mode · save · toggle Private (note mode) · dismiss (keeps draft) |
| Toast | ⌘Z | Undo the last toast action when the toast is visible |

Every ⌘ shortcut above, and both global shortcuts, can be changed in Settings › Shortcuts (F14); the
table lists the defaults. Lists, boards, Capture, Toast and `/` keys are fixed.

## 14. Non-functional requirements

- **Reliability:** data is durable once autosaved: the editor saves 600 ms after the last change and
  flushes on blur, route change, window hide and quit; capture drafts save every 300 ms. A hard crash
  can lose at most the last unsaved 600 ms of editor typing. WAL and daily backups protect saved data.
  Migrations are forward-only and run in a transaction. *(Builder call.)*
- **Privacy:** §10.9. API key in Keychain only.
- **Accessibility:** `DESIGN.md` §12.
- **Security:** CSP limited to `self` plus `https://api.anthropic.com`; Tauri capabilities allow only the
  commands and plugins listed in §11.3 and §11.1. Markdown rendering never executes HTML (TipTap schema
  only; AI answers render through a Markdown renderer with HTML disabled).
- **Internationalization:** content in any language; Turkish normalization for search; dates displayed in
  English format per `DESIGN.md` §13.

## 15. Release plan

| Milestone | Contents | Exit criteria |
|---|---|---|
| M0 Foundation | Rust toolchain (`rustup default stable`), Tauri + Vite scaffold, tokens and primitives, `Db` + Rust db commands + migrations, platform layer, seed + web dev mode, spikes (§11.5, FTS5 in rusqlite and sqlite-wasm) | App opens with the 3-pane shell on seed data in both dev modes |
| M1 Capture & notes | F1, F3, F4, F9, F13, sidebar | Daily-usable without AI |
| M2 AI organize | F5, F6 (data + Links tab), F10, queue, Settings › AI | Captured notes get filed and linked |
| M3 Tasks | F2, F11, F12, task detail, action items → tasks | Delegation flow works end to end |
| M4 Graph & AI chat | Graph UI (panel + full), F7, F8, project briefs | KR3 self-test: 10 questions written in advance against the seed data plus 2 weeks of real notes |
| M5 Polish | F14–F18, onboarding, export, backups, performance budgets, `DESIGN.md` §15 checklist, a11y pass | All ACs and budgets pass |

Build approach: after M0 fixes the shared contracts (tokens, primitives API, `Db`, repositories'
signatures, platform layer, AI client interface), M1–M4 run as parallel tracks owned by separate
agents with disjoint folders, integrated by the lead. The implementation plan defines the tracks.

## 16. Assumptions and open questions

**Assumptions**

- A1 One user, one Mac (Apple Silicon, macOS 13+), roughly ≤ 20,000 notes and ≤ 15 team members.
- A2 Notes are mostly Turkish and English text.
- A3 The user accepts sending non-private notes to the Anthropic API.
- A4 ⌃⌥N and ⌃⌥T are free on the user's Mac (they are configurable if not).
- A5 `rusqlite`'s bundled SQLite and the official `@sqlite.org/sqlite-wasm` build include FTS5 (M0 spike
  verifies; fallback for web mode is a LIKE-based search behind the same repository function).

**Open questions (deferred by the user or for later)**

- Q1 ~~Wispr Flow: import its history, watch its output, or keep relying on dictation into the capture
  panel?~~ Decided: read its local history continuously (F16).
- Q2 Import priority among Obsidian, Apple Notes and Notion.
- Q3 Should team members ever see their tasks (sync/sharing)? Would change the backend in v2.

## 17. Glossary

| Term | Meaning |
|---|---|
| Category | A broad life area (Work, Personal…); every note has at most one |
| Project | A named initiative (Nuvio); a note has at most one |
| Topic | A short lowercase theme; a note has up to 5 AI topics plus hashtags |
| Hub | A graph node for a project, person, category or topic that notes connect to |
| Filing | The category and project of a note |
| Locked | A field the user set by hand; AI never changes it |
| Private note | A note never sent to AI |
| Team member | A person with `is_team_member = 1`; can be assigned tasks |
| Action item | An AI-extracted to-do suggestion inside a note; becomes a task when converted |
