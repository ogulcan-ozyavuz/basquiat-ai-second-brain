# Basquiat v1 — Design QA audit (2026-12-24)

> Pre-fix audit against DESIGN.md §15 and refs #1–#3 at 1360×860 and 1000×640 with the seed (web mode). Screenshots went to `/tmp/basquiat-qa/` (54 PNGs, 20 MB) and are not committed. Fix status is in the Fix log at the end.

## Verdict

The app is close to the design. The main window frame matches ref #2 and the spec in every place I measured: the 264px sidebar with a `#E9E9E9` right edge, the 64px header with 24px padding and a `line` bottom rule, 40px nav pills with the 30px `#161D22` ink chip, the 40px pill search field, and the 40px New note button with the exact gradient, rim and shadow. The breadcrumb (16/26 `fg-3` with a 600-weight current segment), `title-lg` 24/32 −0.36px, the 440px right panel with 20px padding, and the 48px folder-tab track (`#F7F7F7`, r20) all match. Note view section cards follow ref #1: ink-dot headers, ◆ bullets, outline chevrons. Quick Capture is exact: 640×218, `rgba(232,232,239,.8)`, r24, e3 shadow. The 1000×640 layout behaves as specified: the right panel…

What a user will notice first:
- **No-API-key banner over note text.** Without a key, a second banner floats over the note content, and the text behind it shows through.
- **No icons on the right-panel tabs.** Graph, Ask AI and Links are label-only on every main screen; ref #1/#2 and §6.6 have icons.
- **AI title sparkle in the wrong place.** The ✦ sits at the far edge of the column instead of right after the title.
- **Graph framing.** The current note isn't centred in Local mode, nodes run under the legend and off the canvas, and hub labels overlap.
- **Settings focus ring.** The black ring stays on "General" after you switch sections, so two items look selected.
- **Ask AI composer.** After sending, the empty composer stays two lines tall instead of shrinking back to the pill.
- **Quick Capture task menu.** The @mention menu stays open and hides the parsed chips.
- **Class-merge bug.** A shared helper drops size overrides, so chips render 28px instead of 24px and the `/` key hint is a rounded square instead of a circle.

## Findings (ranked by what a user notices first)

| # | Screen | Element | Expected (DESIGN § / token) | Actual | Severity | Owner area |
|---|---|---|---|---|---|---|
| 1 | Note, no API key (L-21, L-22) | No-key notice from AICommandBar | §8.10 / §6.22: the banner stays inside its own region; §3.5: never stack layers | `AICommandBar.tsx:143` draws a translucent amber strip above the floating bar, right over the AI insight card. "Add an Anthropic API key to turn on AI organizing…" overlaps "The trial reduces adoption friction." It also repeats the Summary-tab banner ~400px higher. Every first-run user sees this | High | ask |
| 2 | All notes, Note, 1000px overlay (L-01…L-08, S-05…S-07) | Right-panel FolderTabs | §6.6: each tab is a 16px icon + label (`Waypoints` / `Sparkles` / `Link2`), active icon stroke 2. Ref #1/#2 "Comments / Ask AI / Keyword" all have icons | Labels only. `RightPanel.tsx:35-40` never passes `icon` to the items | High | app |
| 3 | Note header (L-02a, S-02) | AI title + ✦ | §6.3: AI title in `fg-3` with a 16px Sparkles at the end of the title (`display` 32/38) | Title is `text-fg-2` (#565656) inside a `flex-1 <input>` (`NoteHeader.tsx:62`). The ✦ lands at the column's right edge (x≈1005 vs. title end ≈655 at 1360px). Being a single-line input, long titles can't wrap | Medium | notes |
| 4 | Note → Graph tab, Local (L-02, L-05, S-05) | Graph camera / fit | §10.1: current note centred on load (`centerAt`, 400ms); legend and zoom float over empty canvas | Current note is off-centre (upper right). The MC cluster runs past the bottom edge and under the "Projects 1 / People 2" legend pills | Medium | graph |
| 5 | /graph and right panel (L-11, S-11, L-01b) | Hub labels (dark glass tags) | §10.1: a readable tag above each hub | Tags overlap: "Ayşe Kaya 75" covers "Nuvio 100"; "Atlas Migration 100" covers the EŞ person node (S-11); "Hiring Q1 100" sits on cluster nodes | Medium | graph |
| 6 | Settings, every section (L-15-*, S-15) | Initial focus | §6.17: active item = `pressed` pill only; §11: focus-visible ring for keyboard focus | The dialog focuses the first nav button, and its 2px ink ring stays on "General" while AI, Categories, Team or Data is active | Medium | settings |
| 7 | Note → Ask AI after sending (L-08 vs. L-06) | Composer | §6.10: same pill as AICommandBar; §6.7: radius `xl` only when content is more than one line | After sending, the empty composer stays ~84px tall with a rounded-xl box instead of the 52px pill | Medium | ask |
| 8 | Quick Capture, Task mode (C-04, C-05) | Mention autocomplete + parsed chips | §7.3.3: menu only while typing the @token; parsed chip row visible under the input | Menu stays open after the token is done and hides the parsed chips ("Fri, Dec 25" and "High" at y 161–193 sit under the menu at y 158–196). The input also has a 1px grey underline that isn't in the spec | Medium | capture |
| 9 | All-notes rows, sidebar search, task cards (L-01a, L-12) | Class overrides through `cn()` | §6.12: row chips use the 24px variant; §5.5: `/` hint in a 24px circle (ref #2) | `src/design/cn.ts` just joins class strings, so base classes beat caller overrides. NoteRow `h-6` loses to Chip `h-7`, so chips measure 28px. SearchField `rounded-pill` loses to Kbd `rounded-xs`, giving a 22px rounded square | Medium | design |
| 10 | Command palette (L-16, S-16) | Command row icons | §6.15: leading icon or dot; §3.7 icon map (`SquarePen`, `SquareCheckBig`, `NotebookText`, `UsersRound`, `Waypoints`, `PanelLeft`, `PanelRight`, `Settings2`) | Every command shows the same `CornerDownRight` ↳ in `fg-3` (`CommandPalette.tsx:95`) | Medium | app |
| 11 | Trash (L-14, S-14) | View title | §3.2: `title-lg` 24/32, −0.015em for view titles | `text-display` 32/38, −0.64px (`TrashPage.tsx:35`), so the title jumps in size next to All notes, My tasks and Team | Medium | notes |
| 12 | My tasks / Team (L-12, L-13, S-12) | Kanban column labels | §6.14: `mono-label`, DM Mono 12/16 `fg-2` | DM Sans 12/16 with mono letter-spacing (0.24px). `font-mono` is missing in `Column.tsx:56`; DayGroupHeader and NavSection include it | Medium (tasks, in progress) | tasks |
| 13 | My tasks / Team headers (L-12, L-13) | Filters + segmented toggles | §8.3: filter chips (Project, Due); segmented items use `label` 14/20 500/600, like Newest/Oldest | Select-style pill buttons, 13/18 w400, 32px tall. Board/List and By status/By person are 13/18 w400 | Medium (tasks, in progress) | tasks |
| 14 | Boards (L-12, L-13b) | Column gap, person header, counts | §3.3: column gap 12; §6.14: PersonColumnHeader is a 72px card inside the column; counts use `mono-num` | Gap ≈16 (measured from the screenshot). Person header sits on the column fill with no card. The "My tasks 20" count is DM Sans (All notes "300" is DM Mono) | Low (tasks, in progress) | tasks |
| 15 | Note → command bar response (L-10) | AIResponseCard | §5.1 / §14: at most one New-note-style dark button per region | Two dark buttons (row "Apply" and footer "Apply all"). The card's top edge cuts through editor text, leaving half-glyphs visible. §6.8 itself asks for both buttons, so this needs a design decision | Low | design / ask |
| 16 | Ask AI answer (L-08) | Message details | §5.9: "Me" avatar is ink with white initials; §6.10: citation is an 18px `subtle` circle with DM Mono 11; §6.18: bold text is `fg` 600, 16px between rows, no rules | "You" shows a grey outline `UserRound` circle. The citation is an underlined "1" on #F7F7F7 and reads as a link. Bold spans are 700. 1px rules separate messages | Low | ask |
| 17 | Summary tab (L-03) | Sections + regenerate | §8.2: Summary · Key points · AI insight · Related; §6.5: regenerate is a ghost 28 `RefreshCw` in the section header | No "Related" section. "Re-organize" is a loose text button above the cards | Low | notes |
| 18 | Settings (L-15-*) | Form controls | §5.6: one control height per row; §3.7: Category → `Shapes`, Team → `UsersRound` | Native `<select>`s with OS chevrons. Mixed heights in one row (key input 40 / Paste 32 / Test 40; "Reveal in Finder" sm next to "Back up now" md). Category rows spend a whole row on ↑/↓ buttons. Nav icons are `Tags` / `Users` | Low | settings |
| 19 | User menu (L-18, S-18) | Menu items | §6.16: 16px `fg-2` icon on each item; items are Settings · Keyboard shortcuts · Quit | No icons; an extra "Trash" item | Low | app |
| 20 | Onboarding (L-20-1…4, S-20-1) | Layout + controls | §7.5: centred welcome card; consistent control sizes | Step 1 content is centred but "Get started" is right-aligned. Step 3: "Paste" (sm, 28) sits beside a 40px input, and the disabled "Test" is nearly invisible on glass. Step 4 list cuts off mid-switch with no fade | Low | app |
| 21 | Dialogs (L-15-*) | Backdrop | §6.17: `rgba(11,15,18,0.18)` + blur 2px | `backdrop-blur-xs` = 4px (`Dialog.tsx:31`, `SettingsDialog.tsx:36`) | Low | design |
| 22 | Note header, Filed row (L-02a) | Category / project chips | §5.7: chip text `small` 500 | 13/19.5 w400; People chips in the same block are 13/18 w500 | Low | notes |
| 23 | Editor + timeline (L-02a, L-01) | Mention pill / snippets | §3.2 Mention: 16px avatar (identity tint 20% + ring) + `label` | Shows the handle "@ayse" with a `gray-200` initial disc. Timeline snippets show raw `@handle` / `#tag` tokens | Low | notes |
| 24 | All notes header (L-01) | Header actions | §8.1: segmented sort + Filter IconButton | Extra "+" IconButton that duplicates the header New note button | Low | notes |
| 25 | Quick Capture (C-01, C-05) | Key hint / chips | §5.4: one key hint per key, 4px gap; chips 28px | "⌘ ↵" is drawn in a single key box; parsed chips are 32px tall | Low | capture |
| 26 | Palette results (L-17, S-17) | Note snippets | — | Snippets start mid-word ("rience and a sustainable…") | Low | app |
| 27 | /graph (L-11) | Local / Global toggle | §7.4: 36px tall in the full graph view | 32px, same as in the panel | Low | graph |
| 28 | All screens, web mode only (L-19, S-*) | Dev toolbar ("Quick note / Quick task") | Not part of the shipped UI | Overlaps the bottom of the sidebar, and the list text in rail mode. Web build only | Low | app |

## Other checks

- **Raw hex scan:** 0 hits for `#[0-9a-fA-F]{3,8}\b` in `src`, excluding `**/tokens.css` and tests. A broader run without `\b` and without the test exclusion also found 0. I ran the same regex through the grep tool rather than the `rg` binary. §15.2 expects only graph-painter fallbacks, so zero passes.
- **Web-mode quirks in the screenshots (not findings):**
  - `capture.html` has no seeded people, so it shows "Add 'ay' to team" and no person chip.
  - Settings › Data shows `:memory:` as the database location.
- **Server:** I had no shell, so I started Vite and ran Playwright through the REA process and Frida tools. The script lived outside the repo and loaded `@playwright/test` with `createRequire`, so `.tmp-qa.mjs` was never created and the repo is untouched. Vite was killed when the run finished (`server_still_up=false` at 00:59:42Z). A last check showed nothing listening on :1490 and no Vite or QA processes left.

## Screenshots (`/tmp/basquiat-qa/`, all viewed)

Large (1360×860):
- `L-01-notes.png`, `L-01a-crop-sidebar-header.png`, `L-01b-crop-rightpanel.png`
- `L-02-note-tab-note.png`, `L-02a-crop-note-header.png`, `L-03-note-tab-summary.png`, `L-04-note-tab-tasks.png`
- `L-05-note-panel-graph.png`, `L-06-note-panel-ask.png`, `L-07-note-panel-links.png`, `L-08-note-panel-ask-answer.png`
- `L-09-note-commandbar-focus.png`, `L-10-note-commandbar-response.png`
- `L-11-graph.png`, `L-12-tasks.png`, `L-13-team.png`, `L-13b-team-by-person.png`, `L-14-trash.png`
- `L-15-settings-general.png`, `L-15-settings-ai.png`, `L-15-settings-categories.png`, `L-15-settings-team.png`, `L-15-settings-data.png`
- `L-16-palette.png`, `L-17-palette-query.png`, `L-18-user-menu.png`, `L-19-sidebar-rail.png`
- `L-20-onboarding-1.png`, `L-20-onboarding-2.png`, `L-20-onboarding-3.png`, `L-20-onboarding-4.png`
- `L-21-note-summary-noai.png`, `L-22-note-panel-ask-noai.png`

Small (1000×640):
- `S-01-notes.png`, `S-02-note-tab-note.png`, `S-03-note-tab-summary.png`, `S-04-note-tab-tasks.png`
- `S-05-note-panel-graph.png`, `S-06-note-panel-ask.png`, `S-07-note-panel-links.png`
- `S-11-graph.png`, `S-12-tasks.png`, `S-13-team.png`, `S-13b-team-by-person.png`, `S-14-trash.png`
- `S-15-settings-general.png`, `S-16-palette.png`, `S-17-palette-query.png`, `S-18-user-menu.png`, `S-20-onboarding-1.png`

Quick Capture (736×656):
- `C-01-capture-note-empty.png`, `C-02-capture-note-typed.png`
- `C-03-capture-task-empty.png`, `C-04-capture-task-mention.png`, `C-05-capture-task-typed.png`

Measured computed styles for each shot are in the same folder as `metrics-<chunk>.json`; `status.log` has the run log.

[Some lines truncated to 768 chars. Use agent://DesignQA:raw:5-5 to read line 5 whole]

## Fix log (lead, 2026-12-24)

| # | Status | Change |
|---|---|---|
| 1 | Fixed | AICommandBar no longer renders its own no-key/offline banner; the Summary tab and Ask panel keep theirs (§8.10). |
| 2 | Fixed | Right-panel tabs carry `Waypoints` / `Sparkles` / `Link2`. |
| 3 | Fixed | Title is an auto-sizing, wrapping textarea; AI titles use `fg-3` and the ✦ sits right after the text. |
| 4 | Fixed | Local graph centres the current note and zooms so the whole neighbourhood fits around it; fit padding 80px clears controls and legend. |
| 5 | Fixed | Hub tags are placed greedily (hovered, then heaviest): above, else below the hub, else skipped; other hubs' discs count as obstacles. |
| 6 | Fixed | Settings focuses the dialog itself on open, not the first nav item. |
| 7 | Fixed | Ask composer height follows its state, so it shrinks back to the pill after sending. |
| 8 | Fixed | The unknown-@handle menu shows only while the cursor is on that token; the off-spec focus underline is gone. |
| 9 | Fixed | `cn()` uses tailwind-merge configured with our text/radius/shadow tokens, so caller overrides win. |
| 10 | Fixed | Palette commands use the §3.7 icon map. |
| 11 | Fixed | Trash title is `title-lg`. |
| 12 | Fixed | `text-mono-label` / `text-mono-num` now carry DM Mono everywhere (utility-layer rule), column labels too. |
| 13 | Fixed | Board/List and By status/By person use the shared `Segmented` (same as Newest/Oldest); filters are Menu pills. |
| 14 | Fixed | Column gap 12; PersonColumnHeader is a 72px card; counts are DM Mono. |
| 19 | Fixed (partly) | User menu items have icons. "Trash" stays: it is the only route to Trash from the menu (lead ruling). |
| 21 | Fixed | Dialog backdrops blur 2px. |
| 24 | Fixed | Extra "+" removed from the All notes header. |
| 27 | Fixed | Full-graph Local/Global toggle is 36px (`ds-tabs-lg`). |
| 15 | Open | Needs a design decision (§6.8 asks for both dark buttons). |
| 16, 17, 18, 20, 22, 23, 25, 26 | Open (Low) | Deferred polish; listed for the next pass. |
| 28 | Not a bug | Dev toolbar exists only in web mode. |
