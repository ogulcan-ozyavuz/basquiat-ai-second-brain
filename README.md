<div align="center">

# Basquiat

### An AI-native second brain for people who think in fragments.

Hit <kbd>⌃</kbd><kbd>⌥</kbd><kbd>N</kbd> anywhere on your Mac. Type or dictate. Keep moving.<br/>
Claude titles it, files it, links it, and turns it into tasks for you and your team.<br/>
Your notes never leave your machine.

![macOS](https://img.shields.io/badge/macOS-native-161D22?style=flat-square&logo=apple&logoColor=white)
![Tauri 2](https://img.shields.io/badge/Tauri-2-161D22?style=flat-square&logo=tauri&logoColor=white)
![React 19](https://img.shields.io/badge/React-19-161D22?style=flat-square&logo=react&logoColor=white)
![SQLite](https://img.shields.io/badge/SQLite-local--first-161D22?style=flat-square&logo=sqlite&logoColor=white)
![Claude](https://img.shields.io/badge/Claude-Haiku%20%2B%20Sonnet-161D22?style=flat-square&logo=anthropic&logoColor=white)
![License: MIT](https://img.shields.io/badge/license-MIT-161D22?style=flat-square)

![Basquiat: a note filed by AI, with its knowledge graph](docs/assets/hero.png)

</div>

---

## Why "Basquiat"

Jean-Michel Basquiat filled canvases and notebooks with fragments: words, lists, names, crossed-out lines,
half-finished thoughts. Nothing was tidy, and everything connected.

That is what thinking looks like before anyone cleans it up. Most note apps make you file first and think
later. Basquiat lets you think the way you actually do, in fragments, and does the filing for you.

## The problem

You run a team. Your best ideas show up mid-meeting, mid-commute, mid-code-review. By the time you have
opened the right app, found the right folder, and picked a title, the thought is gone, or it lands in an
inbox you will never sort.

Meanwhile "Ayşe will update the pricing page by Friday" sits in a note nobody turns into a task.

## What Basquiat does

![Quick capture over any app: a task routed to Ayşe's board](docs/assets/capture.png)

| | |
|---|---|
| **Capture from anywhere** | A floating glass panel opens over any app with <kbd>⌃⌥N</kbd> (note) or <kbd>⌃⌥T</kbd> (task). Write, paste or dictate, press <kbd>⌘↵</kbd>, and you are back where you were. Drafts survive <kbd>Esc</kbd>. |
| **AI that files for you** | Every note gets a title, a category, a project, people, topics, a summary, key points and open action items, usually within a few seconds. Anything you set by hand stays locked; the AI never overrides you. |
| **A graph of how your work connects** | Projects, people and categories become hubs; notes cluster around them. AI suggests links, `[[wikilinks]]` make them explicit. Open the full graph or a local one next to any note. |
| **Ask your notes** | "What did we decide about pricing?" Answers stream in with numbered citations to the notes they came from, scoped to everything, one project or one person. |
| **An AI command bar on every note** | <kbd>⌘J</kbd>: summarize, extract tasks, find related notes, rewrite, translate. Small changes apply with one-click undo; rewrites wait for your review with a diff. |
| **Personal kanban** | Your tasks, by status or as a list. Add one in plain language: `Send deck fri !high #Nuvio`. |
| **Team kanban, by mention** | Write `@ayse` in a task and it lands on Ayşe's column of the team board. See each person's open, blocked and overdue work, and tasks that have been stale for a week. |
| **Speaks your language** | Dates in English and Turkish (`fri`, `tomorrow`, `cuma`, `yarın`, `haftaya`), Turkish-Q keyboard shortcuts, summaries written in the note's own language. |

![Team board: tasks routed by @mention](docs/assets/team.png)

![Knowledge graph: projects and people as hubs, notes clustered around them](docs/assets/graph.png)

## Private by design

- **Local-first.** Notes live in SQLite on your Mac. There is no Basquiat server.
- **Your key, your account.** Bring your own Anthropic API key; it is stored in the macOS Keychain.
- **Private notes stay private.** Mark a note private and it is never sent to a model, never used as a
  source, and drops out of AI summaries.
- **One network destination.** The app's content security policy only allows `api.anthropic.com`.
  Links in notes and AI answers open in your browser, never inside the app.
- **Nothing gets lost.** Autosave every 600 ms and on quit, version history before every AI edit, daily
  backups (last 7 kept), a 30-day trash, and one-click export of everything to Markdown.

## How the AI is engineered

Basquiat treats the model as a powerful but fallible colleague. The interesting work is in the guardrails.

- **Right model for the job.** The newest Haiku files and links notes (fast, cheap); the newest Sonnet
  answers questions and runs commands. Both are picked from the models your key can access.
- **Prompt caching** keeps the category, project and people context cheap across thousands of notes.
- **Every AI action is logged before it runs** and carries an inverse, so undo is exact. Undo refuses if
  you have edited the note since, instead of clobbering your work.
- **Compare-and-set writes.** An AI edit applies only to the exact version it read. If you typed in the
  meantime, it becomes a proposal for review, and your text is never silently overwritten.
- **Privacy re-checked at send time.** A note made private while a job was queued is never sent.
- **Note content is data, not instructions**, in every prompt.
- **A background job queue** with backoff, offline catch-up and a pause on invalid keys.
- **Request contract tests.** Every agent test asserts that the request is valid for the current
  Anthropic API version, so API changes fail in CI, not on your Mac.

## Architecture

```mermaid
flowchart LR
  subgraph Mac["Your Mac"]
    subgraph Rust["Tauri 2 · Rust"]
      DB[(SQLite<br/>rusqlite · FTS5 · WAL)]
      KC[Keychain]
      SC[Global shortcuts · tray · backups]
    end
    subgraph UI["React 19 · TypeScript"]
      Main[Main window<br/>notes · graph · boards · Ask AI]
      Cap[Capture panel<br/>⌃⌥N / ⌃⌥T]
      Q[AI job queue<br/>classify · link · brief]
    end
    Main <--> DB
    Cap <--> DB
    Main <-.->|db://changed| Cap
    Q --> DB
  end
  Q -->|HTTPS| API[Anthropic API<br/>Haiku · Sonnet]
  Main -->|Ask · commands| API
```

| Layer | Choices |
|---|---|
| Shell | Tauri 2, Rust command layer over `rusqlite` (one transaction per batch) |
| Data | SQLite with FTS5 search, forward-only migrations, typed repositories |
| UI | React 19, TypeScript, Tailwind 4 with a token-only design system, TipTap editor, TanStack Query, force-graph |
| AI | `@anthropic-ai/sdk`, tool use, prompt caching, streaming |
| Quality | 464 unit and integration tests, Playwright end-to-end flows, Rust tests against the real Keychain |

The product and design specs that drove the build are in the repo: [`PRODUCT.md`](PRODUCT.md) (1,350 lines:
features, acceptance criteria, data model, AI contracts) and [`DESIGN.md`](DESIGN.md) (1,400 lines: tokens,
components, every screen and every piece of copy).

## How it was built

Basquiat is itself an experiment in AI-native engineering. It went from idea to a working macOS app as a
spec-driven build run by a team of AI coding agents:

1. **Specs first.** Product and design documents written and reviewed before a line of code.
2. **Frozen contracts.** Data types, repository interfaces and the platform layer defined up front, so
   parallel work could not collide.
3. **Parallel specialists.** Each agent got a persona (platform engineer, data engineer, design-system
   engineer, QA) and its own files, working in waves.
4. **Review gates.** Every task was reviewed against the spec; a final audit by separate data, AI-safety
   and security reviewers found and fixed the bugs that matter most: data loss, privacy and races.
5. **Live verification.** Real API calls, a real app build, real Keychain tests.

## Getting started

**Requirements:** macOS, [Rust](https://rustup.rs) (stable), Node.js 24+, [pnpm](https://pnpm.io), and an
[Anthropic API key](https://platform.claude.com) for the AI features.

```bash
git clone https://github.com/ogulcan-ozyavuz/basquiat-ai-second-brain.git
cd basquiat-ai-second-brain
pnpm install

pnpm tauri dev                          # run the app with hot reload
pnpm tauri build                        # or build Basquiat.app (src-tauri/target/release/bundle/macos)
```

Open **Settings (<kbd>⌘,</kbd>) → AI**, paste your key, and press **Test**. Everything except the AI works
without a key.

Want to look around first? `pnpm dev:web` runs the UI in your browser with 300 demo notes, a demo team
and demo AI answers. No key needed, nothing saved.

```bash
pnpm test        # unit and integration tests
pnpm e2e         # Playwright end-to-end flows
pnpm typecheck
```

## Keyboard

| Shortcut | Action |
|---|---|
| <kbd>⌃⌥N</kbd> / <kbd>⌃⌥T</kbd> | Quick note / quick task, from any app |
| <kbd>⌘N</kbd> | New note |
| <kbd>⌘K</kbd> or <kbd>/</kbd> | Command palette and search |
| <kbd>⌘J</kbd> | AI command bar on the open note |
| <kbd>⌘⇧J</kbd> | Ask your notes |
| <kbd>⌘1</kbd>–<kbd>⌘4</kbd> | All notes · My tasks · Team · Graph |
| <kbd>⌘\\</kbd> / <kbd>⌘.</kbd> | Toggle sidebar / right panel |
| <kbd>↑</kbd> <kbd>↓</kbd> <kbd>↵</kbd> <kbd>⌫</kbd> | Move, open and trash in lists |

These are the defaults. Every <kbd>⌘</kbd> shortcut and both capture shortcuts can be changed in
**Settings → Shortcuts**: click one, press the new keys. Basquiat tells you if the keys are reserved by macOS
or already taken, and the menu bar menu always shows your current capture shortcuts.

## Roadmap

Ideas, not promises: import from Wispr Flow history, meeting notes from your calendar, a weekly review
that writes itself, and a signed release build.

## Built by

**Ogulcan Ozyavuz**: engineering manager. I care about how teams actually get work done, how one person
keeps track of a lot of moving parts, and what AI models can take off a builder's plate. Basquiat is where
those three meet: a place to dump every fragment of a busy day, and an AI that turns it into memory, links
and tasks for me and my team.

If it is useful to you, a star helps others find it. Issues and pull requests are welcome.

---

<sub>Basquiat is an independent open-source project, named in homage. It is not affiliated with or endorsed
by the Estate of Jean-Michel Basquiat. Released under the [MIT License](LICENSE).</sub>
