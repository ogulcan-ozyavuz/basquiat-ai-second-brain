# Basquiat — Design System & Visual Specification

> Status: v1 spec · Owner: Ogulcan · Platform: macOS desktop (Tauri 2 webview, React, Tailwind CSS v4)
> This document is the single source of truth for how Basquiat looks, moves and feels.
> Builders implement from it without guessing. If something is missing, follow §16 "Decision rules".
> Product behavior lives in `PRODUCT.md`. This file covers only the visual layer and interaction feel.

---

## 0. How to use this document

- **Tokens first.** Every color, size, radius, shadow and duration in the UI comes from a token in §4.
  Component code never contains raw hex values or pixel magic numbers. The exceptions are 1px hairlines
  and the graph canvas renderer, which reads tokens through `getComputedStyle` (§10.1).
- **Measured vs derived.** Values marked **(M)** were measured from the reference images by sampling
  pixels (median of 5×5 patches, edge profiles). Values marked **(D)** were derived to complete the
  system and follow the same logic. Do not "correct" (M) values by eye.
- **Units.** All sizes are CSS px at 1× (WKWebView on Retina renders them at 2×). Font sizes use rem in
  code (`1rem = 16px`); this document writes px for readability.
- **Names.** Component names in this document (`NavItem`, `ObsidianButton`, `FolderTabs`…) are the React
  component names to use.

---

## 1. Design DNA

Five rules, distilled from the three references. Every screen must pass all five.

1. **Calm monochrome, ink accents.** The interface is white and near-white grays. The only strong tone is
   a near-black "ink" (`#161D22` (M)) used for primary actions, active states, icons and badges. There is
   no brand hue in the chrome.
2. **Color only means identity.** Saturated color appears only to identify a *thing*: a category, a
   project, a person, a task status. In the references this is the speaker palette (violet, emerald,
   tangerine, fuchsia). Color is never decoration and never body text.
3. **Pills and soft nests.** Controls are pill-shaped (fully rounded). Content sits in rounded cards, and
   cards nest: a white card holds light-gray section cards, which hold white content. Each nesting level
   changes the fill by one step (`#FFFFFF → #F7F7F7 → #FAFAFA/#FFFFFF`) and adds a 1px hairline.
4. **Black dots mark structure.** Section headers start with a small solid ink circle holding a white
   glyph. Lists use small solid ink diamonds (◆). An active nav item gets an ink circle chip. These dots
   are the system's typography of emphasis.
5. **Air over lines.** Generous padding (24–32px around content) and very light hairlines (`#E9E9E9`
   (M), `#EEEEEE` (M)) separate regions. Shadows are barely visible. The UI must never look busy.

**Feel:** a quiet, premium tool that feels like paper on a bright day. The scenic sky and grass of the
references sets the mood: open, light, optimistic. We bring that mood in through the Quick Capture glass
panel (§7.3), empty states (§8.10) and the app icon, not by putting a photo behind the main window.

---

## 2. Reference analysis

| Ref | What it shows | We adopt | We drop |
|---|---|---|---|
| #1 | Content column close-up: breadcrumb bar, large title, meta row, participant chips, segmented tabs, accordion section cards, player, comment thread with Ask AI tab | Breadcrumb + icon buttons + obsidian primary pill; title + meta row; chip style; segmented tab card with icon buttons on the right; accordion cards with ink-dot headers; ◆ bullets; comment layout | Video tiles, audio player, timestamps scrubber (no meeting recording in v1) |
| #2 | Full 3-column app: sidebar (logo, search pill with `/` kbd, mono section labels, nav with ink icon chip for active, workspace list, user card), content column, right column with tabs (Comments / Ask AI / Keyword) | The whole main window frame (§7.1): sidebar anatomy, header bar across center+right, center note column, right panel with three folder tabs | "Features/Workspace" taxonomy (replaced by our IA, `PRODUCT.md` §7) |
| #3 | A single narrow card floating over a sky/grass scene, cool-tinted gray (`#E8E8EF` (M)), with tabs track `#E1E1E8` (M) | The Quick Capture panel material and silhouette (§7.3): a floating, cool, glassy card over the desktop | The scenery photo itself (the user's desktop is the scenery) |

Shared observations used throughout:

- The multi-color **segmented timeline bar** (speaker turns) becomes our **identity distribution bar**
  (§6.20) and the **AI activity bar** (§9.3).
- **Dark glass name tags** on video tiles (`● Sarah Mitchell`) become **graph hub labels** (§10.1) and
  hover labels.
- **Comment rows** (avatar, bold name, gray time pill, reaction chips, reply) become **task updates** and
  **Ask AI messages** (§6.18, §6.19).

---

## 3. Foundations

### 3.1 Color

#### 3.1.1 Neutral ramp

| Token | Hex | Source | Typical use |
|---|---|---|---|
| `white` | `#FFFFFF` | (M) main panel, cards | Surfaces, inner content, active folder tab |
| `gray-25` | `#FAFAFA` | (M) accordion body | Sunken content inside gray section cards |
| `gray-50` | `#F7F7F7` | (M) sidebar, tracks, icon buttons, chips, accordion header | Shell background, fills, tracks |
| `gray-75` | `#F2F2F2` | (D) | Hover fill on white |
| `gray-100` | `#F3F3F3` | (M) kbd hint | Kbd, pressed fill on gray-50 |
| `gray-150` | `#EEEEEE` | (M) column divider, title rule | Subtle hairlines |
| `gray-200` | `#E9E9E9` | (M) sidebar edge, header rule, active nav pill | Default hairline, active nav fill, pressed fill |
| `gray-250` | `#E3E3E6` | (D) | Graph edges, dashed placeholders |
| `gray-300` | `#D4D4D8` | (D) | Strong borders, input hover border, link underline |
| `gray-400` | `#A3A3A8` | (D) | Disabled icons, todo-status dot |
| `gray-450` | `#8E8E93` | (D) | Placeholder text, disabled text (3.3:1 on white) |
| `gray-500` | `#6C6C6C` | (M) meta text | Tertiary text: meta, timestamps (5.2:1 on white) |
| `gray-600` | `#565656` | (M) body text | Secondary text: body copy in cards, snippets (7.3:1) |
| `gray-700` | `#3D3F42` | (D) | Icons on subtle fills when ink is too heavy |
| `ink-700` | `#373C43` | (M) pause button | Hover state of obsidian, inverse surfaces |
| `ink-800` | `#242A30` | (M) primary button body | Obsidian gradient middle |
| `ink-900` | `#161D22` | (M) primary button edge; nav chip `#141A20` (M); badge `#1A1E21` (M) | Ink: active chips, badges, primary icons, focus ring |
| `black` | `#0B0F12` | (D, title sampled ≈ `#000`) | Primary text, titles, obsidian border |

#### 3.1.2 Semantic tokens (components use only these)

| Semantic token | Value | Meaning |
|---|---|---|
| `shell` | `gray-50` | Window background behind sidebar |
| `surface` | `white` | Main content sheet, cards, popovers |
| `subtle` | `gray-50` | Tracks, chips, icon button fills, section card headers, kanban columns |
| `sunken` | `gray-25` | Content wells inside subtle cards, code blocks |
| `hover` | `gray-75` | Hover fill on `surface` |
| `hover-on-subtle` | `#EFEFEF` (D) | Hover fill on `subtle` |
| `pressed` | `gray-200` | Pressed fill; active nav item pill |
| `line` | `gray-200` | Default 1px borders and region dividers |
| `line-subtle` | `gray-150` | Inner dividers, rules under titles |
| `line-strong` | `gray-300` | Input hover border, checkbox border, link underline |
| `fg` | `black` | Primary text, headings |
| `fg-2` | `gray-600` | Secondary text, body copy inside cards, snippets |
| `fg-3` | `gray-500` | Meta: dates, counts, labels, timestamps |
| `fg-4` | `gray-450` | Placeholder, disabled |
| `fg-inverse` | `white` | Text on ink and obsidian |
| `ink` | `ink-900` | Active chips, badges, check fills, focus ring |
| `selection` | `rgba(91, 59, 247, 0.16)` (D) | Text selection (violet tint) |

#### 3.1.3 Identity palette

Used for categories, projects, people and graph nodes. The first four are measured from the speaker
segments of ref #2. The last four complete an 8-hue wheel at the same saturation and lightness.

| Token | Hex | Source | Default assignment |
|---|---|---|---|
| `id-violet` | `#5B3BF7` | (M) | Category: Work |
| `id-emerald` | `#23BF8E` | (M) | Category: Personal |
| `id-tangerine` | `#FA9860` | (M) | Category: Ideas |
| `id-fuchsia` | `#F939FB` | (M) | Category: Team & People |
| `id-azure` | `#2F8CF5` | (D) | Category: Learning |
| `id-amber` | `#F2B33D` | (D) | Next new category/project |
| `id-rose` | `#F2557A` | (D) | Next |
| `id-teal` | `#19B3C4` | (D) | Next |

Assignment rule: a new category, project or person takes the next palette entry that is least used in
its kind, in table order. Users can change any color in Settings.

Each identity color has four derived forms (via `color-mix` or Tailwind's `/opacity` modifier):

| Form | Recipe | Use |
|---|---|---|
| solid | 100% | Dots (8px), graph nodes, segment bars, avatar ring |
| tint | 12% over white | Chip background for selected filters, avatar background |
| tint-strong | 20% over white | Hover on tinted chip |
| ring | 2px solid white around a solid dot | The "speaker dot" look: always draw the white ring when a dot sits on a photo, tint or glass |

**Contrast rule:** identity colors are never used for text on white, except `id-violet` (6.2:1) in
links inside AI answers. Emerald, tangerine, fuchsia, amber and teal fail AA as text. Put them next to
ink or `fg-2` text as a dot instead.

#### 3.1.4 Status colors

| Status | Dot | Tint bg | Text on tint | Use |
|---|---|---|---|---|
| To do | `gray-400` | `subtle` | `fg-2` | Task status |
| In progress | `id-azure` | azure 12% | `#1F5FA8` (D) | Task status |
| Blocked | `id-rose` | rose 12% | `#B4233F` (D) | Task status, overdue due chip |
| Done | `id-emerald` | emerald 12% | `#127456` (D) | Task status, success toast icon |
| Warning | `id-amber` | amber 14% | `#8A5A00` (D) | Offline/AI quota banners |
| Danger | `#E5484D` (D) | `#E5484D` 10% | `#B42328` (D) | Destructive confirm, errors |

All "text on tint" values reach ≥ 4.5:1 on their tint.

#### 3.1.5 Materials

| Material | Recipe | Where |
|---|---|---|
| **Obsidian** (primary action) | background `radial-gradient(120% 140% at 50% -10%, #5A6068 0%, #2A3036 45%, #161B20 100%)`; border `1px solid #0B0F12`; shadow `inset 0 0 0 1px rgba(255,255,255,0.10), inset 0 1px 0 rgba(255,255,255,0.22), 0 1px 2px rgba(11,15,18,0.24), 0 6px 14px -6px rgba(11,15,18,0.45)` | Primary buttons, send button, ink icon buttons. Matches ref "Save Changes": glossy center highlight, dark rim, thin inner light ring |
| **Cool glass** (capture panel) | In the capture window: solid `#E8E8EF` (`--color-glass-solid`); in the in-app web overlay: `rgba(232,232,239,0.80)` + 24px backdrop blur. Border `1px solid rgba(255,255,255,0.65)`; inner track `rgba(225,225,232,0.90)`; panel shadow `--shadow-e3` | Quick Capture panel only. Matches ref #3 (`#E8E8EF` (M), track `#E1E1E8` (M)) |
| **Dark glass tag** | background `rgba(17,21,25,0.72)`, `backdrop-filter: blur(8px)`; text white 12/16 500; leading 8px identity dot with 1.5px white ring | Graph hub labels, hover labels on canvas, the "Saved" confirmation in Quick Capture |
| **Sky** | linear-gradient(180deg, `#C7E0FC` (M) 0%, `#DFEBF9` (M) 55%, `#F7F7F7` 100%) plus 3 soft white radial "clouds" (`radial-gradient(closest-side, rgba(255,255,255,0.85), transparent)`) | Empty states, onboarding, Settings header art, app icon |

### 3.2 Typography

**Families** (both SIL OFL, bundled locally, never loaded from a CDN):

- **DM Sans Variable** (`@fontsource-variable/dm-sans`, axes `wght 100–1000`, `opsz 9–40`): all UI and
  note text. It matches the references (double-story `a`, geometric low-contrast, straight-tailed `y`).
- **DM Mono** 400/500 (`@fontsource/dm-mono`): section labels, kbd hints, times, counts, code. It matches
  the mono "Features / Workspace" labels and the `00:50:12` timestamps.

Global settings: `font-optical-sizing: auto`, `-webkit-font-smoothing: antialiased`,
`text-rendering: optimizeLegibility`. Numbers in tables, counts and times use
`font-variant-numeric: tabular-nums`.

**Type scale**

| Token | Size / line height | Weight | Tracking | Use |
|---|---|---|---|---|
| `display` | 32 / 38 | 600 | -0.02em | Note title, project title |
| `title-lg` | 24 / 32 | 600 | -0.015em | View titles: "All notes", "My tasks", "Team" |
| `title` | 18 / 26 | 600 | -0.01em | Dialog titles, kanban person header names |
| `heading` | 15 / 22 | 600 | -0.005em | Section card headers, breadcrumb current page, card titles |
| `body-lg` | 16 / 26 | 400 | 0 | Editor body text, AI answers |
| `body` | 14 / 22 | 400 | 0 | Default UI text, snippets, section card content |
| `label` | 14 / 20 | 500 | 0 | Buttons, tabs, nav items, chip text |
| `small` | 13 / 18 | 400 | 0 | Meta rows, secondary chip text, list metadata |
| `caption` | 12 / 16 | 500 | 0.005em | Badges, time pills, tag pills, tooltips |
| `mono-label` | DM Mono 12 / 16 | 400 | 0.02em | Sidebar section labels, kanban column labels, field labels in Settings |
| `mono-num` | DM Mono 13 / 18 | 500 | 0 | Times, counts in pills, shortcut glyphs |

Rules:

- Max two weights per element group: 400 and 600 for text, 500 for interactive labels.
- Titles use `fg`. Body copy inside cards uses `fg-2` (as in the refs). Editor body text uses `fg`
  for comfortable long reading.
- Editor measure: max 720px wide (about 75 characters at 16px).
- Truncate single-line labels with an ellipsis; never wrap nav items, chips or breadcrumb segments.
- Turkish text must render correctly: test `İıŞşĞğÜüÖöÇç` in every font weight (DM Sans covers Latin
  Extended-A). Use `lang` attributes so `text-transform` follows Turkish rules (`i → İ`).
- We do not use uppercase labels. The mono label is the system's "small caps".

**Editor typography (note body)**

| Markdown | Spec |
|---|---|
| H1 | 24/32, 600, -0.015em, margin 28 top / 8 bottom |
| H2 | 20/28, 600, -0.01em, margin 24 / 6 |
| H3 | 17/26, 600, margin 20 / 4 |
| Paragraph | 16/26, `fg`, margin 0 / 12 |
| Bullet list | 6×6px solid `ink` diamond (rotated square, radius 1px), 10px gap, aligned to the x-height center; nested level uses a 1.5px `ink` hollow diamond; third level a 4px `fg-3` dot |
| Ordered list | DM Mono 14 `fg-3` numbers, tabular, right-aligned in a 20px gutter |
| Task list | 18px checkbox, radius 6, 1.5px `line-strong` border; checked = `ink` fill + 12px white check, label becomes `fg-3` with line-through `gray-300` |
| Blockquote | 3px rounded bar `gray-200` on the left, 14px inset, text `fg-2` |
| Inline code | DM Mono 14, `subtle` bg, radius 6, padding 1px 6px |
| Code block | DM Mono 13/20, `sunken` bg, 1px `line-subtle`, radius 12, padding 14 16 |
| Link | `fg`, underline 1px `line-strong`, offset 3px; hover underline `ink` |
| Wikilink `[[Note]]` | `fg` 500 with a 6px dot in the target note's category color before the text, dotted underline `gray-300`; missing target shows `fg-3` with a dashed underline |
| Mention `@Name` | Inline pill: `subtle` bg, radius 999, padding 1px 8px 1px 2px, 16px avatar, `label` text; hover `hover-on-subtle` |
| HR | 1px `line-subtle`, 24px vertical margin |
| Image `![alt](attachments/…)` | Block on its own line, natural size up to the 720px measure and 560px tall, 1px `line-subtle` border, radius 12 (`--radius-md`), margin 4 / 12; draggable to move. Selected = 2px `ink` outline, 2px offset. Missing file = 240×96 placeholder, 1px dashed `line-strong`, `subtle` bg, `small` `fg-3` "Image not found" |
| Selection | `selection` token; caret color `ink` |

### 3.3 Spacing and layout grid

Base unit 4px. Allowed steps: `0, 2, 4, 6, 8, 10, 12, 14, 16, 20, 24, 28, 32, 40, 48, 64`.

| Context | Value |
|---|---|
| Sidebar inner padding | 16 horizontal, 12 top below the traffic lights |
| Header bar height | 64; horizontal padding 24 |
| Center column padding | 32 horizontal, 28 top, 120 bottom (room for the AI command bar) |
| Right panel padding | 20 all sides |
| Card padding | 16 (section card content), 20 (standalone cards) |
| Gap between section cards | 12 |
| Gap between chips | 8 |
| Gap icon ↔ label | 10 in nav items, 8 in buttons, 6 in chips |
| Kanban column gap | 12; card gap 8 |

**Fixed dimensions**

| Element | Size |
|---|---|
| Sidebar expanded | 264 wide |
| Sidebar rail (collapsed) | 72 wide |
| Header bar | 64 tall |
| Right panel | default 440, min 360, max 640, user-resizable, width persisted |
| Center column | min 520; editor content max 720, centered when the column is wider |
| Control heights | sm 28 · md 36 · lg 40 |
| Nav item | 40 tall, ink icon chip 30 |
| Icon button | 36 (default), 32 (in tracks), 28 (inline) |
| Avatars | 16 inline mention · 20 chip · 24 card · 32 header · 40 user card |
| Kanban column | 300 wide (status board), 280 (person board) |
| Quick Capture panel | 640 wide, height 200–560 auto |
| Main window | default 1360×860, min 1000×640 |

### 3.4 Radii

| Token | px | Use |
|---|---|---|
| `xs` | 6 | Kbd, inline code, checkbox |
| `sm` | 8 | Small inline tags, menu item highlight |
| `md` | 12 | Active segmented tab, code block, inputs inside cards, toast |
| `lg` | 16 | Section cards, task cards, graph canvas card, popovers |
| `xl` | 20 | Outer tab cards, kanban columns, right panel card, dialogs |
| `2xl` | 24 | Quick Capture panel |
| `pill` | 9999 | Buttons, icon buttons, chips, search field, nav items, user card, tags |

Nested radii follow `inner = outer − padding` (minimum 8). Example: outer tab card radius 20 with
padding 8 → section cards radius 12–16 (use `lg` 16 when padding is ≤ 6).

### 3.5 Borders and hairlines

- Region dividers (sidebar | content, header bottom, center | right): 1px `line`.
- Rule under the title block: 1px `line-subtle`, full content width, 20px above and below.
- Cards: 1px `line`. Section cards inside a card: 1px `#EBEBEB` (between `line` and `line-subtle`;
  use `line` in code, the difference is invisible).
- Chips and pills on white: 1px `line`. Pills on `subtle`: no border.
- Never stack two borders: a card inside a card has its own border, but the outer card keeps its
  padding between them (8px minimum).

### 3.6 Elevation

Elevation comes from fills and hairlines first, shadows second.

| Token | Recipe | Use |
|---|---|---|
| `e0` | none | Anything resting on shell or surface |
| `e1` | `0 1px 2px rgba(16,24,32,0.04)` + 1px `line` border | Cards, chips on white, task cards |
| `e2` | `0 2px 6px rgba(16,24,32,0.06), 0 10px 24px -6px rgba(16,24,32,0.12)` + 1px `line` | Menus, popovers, autocomplete, dragged card, tooltips (tooltips use ink fill, no border) |
| `e3` | `0 8px 20px -8px rgba(16,24,32,0.14), 0 28px 64px -16px rgba(16,24,32,0.30)` + `inset 0 1px 0 rgba(255,255,255,0.7)` | Quick Capture, dialogs, command palette, right-panel overlay |
| `inset-track` | `inset 0 1px 1px rgba(16,24,32,0.03)` | Segmented tab tracks, search field |

### 3.7 Iconography

- Library: **lucide-react**, `strokeWidth={1.75}`, `absoluteStrokeWidth` off, color `currentColor`.
- Sizes: 18 in nav and icon buttons, 16 in chips and meta rows, 14 inside 20px ink dots and badges.
- Default color `fg` (ink-ish). Inactive tabs and meta use `fg-3`.
- **Active glyph treatment:** in an active nav item the icon sits in a 30px `ink` circle, rendered white
  at 16px. Prefer filled variants where Lucide has none; we accept the stroke icon in white.
- **Ink dot header:** 20px `ink` circle with a 12px white glyph, used on section cards ("Summary",
  "Key points", "AI insight", "Related").
- **Meta tile:** meta icons (calendar, clock, source) sit in a 24px square tile, radius 6, `subtle` fill,
  16px glyph `fg-2` (ref #1 "April 7, 2024" row).

Icon map (use exactly these Lucide names):

| Concept | Icon |
|---|---|
| All notes | `NotebookText` |
| My tasks | `SquareCheckBig` |
| Team | `UsersRound` |
| Graph | `Waypoints` |
| Ask AI / AI | `Sparkles` |
| Category | `Shapes` |
| Project | `FolderKanban` |
| Person | `UserRound` |
| Search | `Search` |
| New note | `SquarePen` |
| Settings | `Settings2` |
| Sidebar toggle | `PanelLeft` |
| Right panel toggle | `PanelRight` |
| Share/export | `FileUp` |
| More | `Ellipsis` |
| Calendar/date | `CalendarDays` |
| Time | `Clock3` |
| Source: capture | `Zap` |
| Source: dictation | `Mic` |
| Pin | `Pin` |
| Private (AI excluded) | `ShieldOff` |
| Link | `Link2` |
| Due date | `CalendarClock` |
| Priority | `Flag` |
| Send | `ArrowUp` |
| Chevron (accordion/section) | `ChevronDown` |
| Add | `Plus` |
| Undo | `Undo2` |
| Expand graph | `Maximize2` |
| Fit graph | `Scan` |

### 3.8 Motion

| Token | Value | Use |
|---|---|---|
| `dur-instant` | 80ms | Pressed states |
| `dur-fast` | 120ms | Hover fills, color changes |
| `dur-base` | 180ms | Tab indicator, chevrons, chip appearance, popover in |
| `dur-slow` | 240ms | Sidebar collapse, right panel, accordion height |
| `dur-enter` | 280ms | Quick Capture enter, dialogs, toasts |
| `ease-out` | `cubic-bezier(0.2, 0.8, 0.2, 1)` | Everything entering or expanding |
| `ease-in` | `cubic-bezier(0.4, 0, 1, 1)` | Exits (use 0.7× the enter duration) |
| `ease-standard` | `cubic-bezier(0.4, 0, 0.2, 1)` | Position changes, reorder |
| `spring-soft` | stiffness 380, damping 32, mass 0.9 (motion library) | Kanban reorder, tab indicator slide |

Choreography:

- **Quick Capture enter:** opacity 0→1, scale 0.96→1, translateY −8→0, `dur-enter`, `ease-out`.
  Exit: opacity →0, scale →0.98, 160ms `ease-in`. The window must accept keystrokes from frame 0.
  Animation never delays focus.
- **Sidebar collapse:** width 264→72 with labels fading out over the first 100ms (opacity) so text never
  squashes; icons stay fixed at their x position.
- **Right panel:** width animates; the graph canvas resizes after the transition ends (debounced 50ms),
  not on every frame.
- **Accordion:** height auto via a measured height transition, `dur-slow`; the chevron rotates 180°
  `dur-base`.
- **Tabs:** the active pill or underline slides between tabs (`spring-soft`, shared layout id).
- **Kanban drag:** lifted card scales to 1.02, rotates 1.5°, gets `e2`; drop settles with `spring-soft`.
- **List insertions** (new note arrives in the timeline): height 0→auto + fade, 240ms. Avoid reflow
  jumps elsewhere.
- **Reduced motion** (`prefers-reduced-motion: reduce`): disable transforms and slides; keep
  opacity fades at `dur-fast`; the AI activity bar becomes a static segmented bar with pulsing opacity.

---

## 4. Token implementation

Create `src/design/tokens.css` exactly as below and import it once from both window entry points.
Tailwind v4 generates utilities from `@theme` (`bg-surface`, `text-fg-2`, `border-line`, `rounded-lg`,
`shadow-e2`, `text-heading`, `font-mono`, `ease-out`…).

```css
@import "tailwindcss";
@import "@fontsource-variable/dm-sans";
@import "@fontsource/dm-mono/400.css";
@import "@fontsource/dm-mono/500.css";

@theme {
  /* Families */
  --font-sans: "DM Sans Variable", "DM Sans", ui-sans-serif, -apple-system, "SF Pro Text", system-ui, sans-serif;
  --font-mono: "DM Mono", ui-monospace, "SF Mono", Menlo, monospace;

  /* Neutral base */
  --color-white: #ffffff;
  --color-gray-25: #fafafa;
  --color-gray-50: #f7f7f7;
  --color-gray-75: #f2f2f2;
  --color-gray-100: #f3f3f3;
  --color-gray-150: #eeeeee;
  --color-gray-200: #e9e9e9;
  --color-gray-250: #e3e3e6;
  --color-gray-300: #d4d4d8;
  --color-gray-400: #a3a3a8;
  --color-gray-450: #8e8e93;
  --color-gray-500: #6c6c6c;
  --color-gray-600: #565656;
  --color-gray-700: #3d3f42;
  --color-ink-700: #373c43;
  --color-ink-800: #242a30;
  --color-ink-900: #161d22;
  --color-black: #0b0f12;

  /* Semantic */
  --color-shell: var(--color-gray-50);
  --color-surface: var(--color-white);
  --color-subtle: var(--color-gray-50);
  --color-sunken: var(--color-gray-25);
  --color-hover: var(--color-gray-75);
  --color-hover-on-subtle: #efefef;
  --color-pressed: var(--color-gray-200);
  --color-line: var(--color-gray-200);
  --color-line-subtle: var(--color-gray-150);
  --color-line-strong: var(--color-gray-300);
  --color-fg: var(--color-black);
  --color-fg-2: var(--color-gray-600);
  --color-fg-3: var(--color-gray-500);
  --color-fg-4: var(--color-gray-450);
  --color-fg-inverse: var(--color-white);
  --color-ink: var(--color-ink-900);

  /* Identity */
  --color-id-violet: #5b3bf7;
  --color-id-emerald: #23bf8e;
  --color-id-tangerine: #fa9860;
  --color-id-fuchsia: #f939fb;
  --color-id-azure: #2f8cf5;
  --color-id-amber: #f2b33d;
  --color-id-rose: #f2557a;
  --color-id-teal: #19b3c4;

  /* Status text-on-tint */
  --color-status-progress-fg: #1f5fa8;
  --color-status-blocked-fg: #b4233f;
  --color-status-done-fg: #127456;
  --color-warning-fg: #8a5a00;
  --color-danger: #e5484d;
  --color-danger-fg: #b42328;

  /* Glass */
  --color-glass: rgba(232, 232, 239, 0.8);
  --color-glass-track: rgba(225, 225, 232, 0.9);
  --color-glass-edge: rgba(255, 255, 255, 0.65);
  --color-tag-glass: rgba(17, 21, 25, 0.72);

  /* Type scale */
  --text-display: 2rem;        --text-display--line-height: 2.375rem; --text-display--letter-spacing: -0.02em;  --text-display--font-weight: 600;
  --text-title-lg: 1.5rem;     --text-title-lg--line-height: 2rem;    --text-title-lg--letter-spacing: -0.015em; --text-title-lg--font-weight: 600;
  --text-title: 1.125rem;      --text-title--line-height: 1.625rem;   --text-title--letter-spacing: -0.01em;     --text-title--font-weight: 600;
  --text-heading: 0.9375rem;   --text-heading--line-height: 1.375rem; --text-heading--letter-spacing: -0.005em;  --text-heading--font-weight: 600;
  --text-body-lg: 1rem;        --text-body-lg--line-height: 1.625rem;
  --text-body: 0.875rem;       --text-body--line-height: 1.375rem;
  --text-label: 0.875rem;      --text-label--line-height: 1.25rem;    --text-label--font-weight: 500;
  --text-small: 0.8125rem;     --text-small--line-height: 1.125rem;
  --text-caption: 0.75rem;     --text-caption--line-height: 1rem;     --text-caption--letter-spacing: 0.005em;   --text-caption--font-weight: 500;
  --text-mono-label: 0.75rem;  --text-mono-label--line-height: 1rem;  --text-mono-label--letter-spacing: 0.02em;
  --text-mono-num: 0.8125rem;  --text-mono-num--line-height: 1.125rem; --text-mono-num--font-weight: 500;

  /* Radii */
  --radius-xs: 6px;
  --radius-sm: 8px;
  --radius-md: 12px;
  --radius-lg: 16px;
  --radius-xl: 20px;
  --radius-2xl: 24px;
  --radius-pill: 9999px;

  /* Elevation */
  --shadow-e1: 0 1px 2px rgba(16, 24, 32, 0.04);
  --shadow-e2: 0 2px 6px rgba(16, 24, 32, 0.06), 0 10px 24px -6px rgba(16, 24, 32, 0.12);
  --shadow-e3: 0 8px 20px -8px rgba(16, 24, 32, 0.14), 0 28px 64px -16px rgba(16, 24, 32, 0.3), inset 0 1px 0 rgba(255, 255, 255, 0.7);
  --shadow-inset-track: inset 0 1px 1px rgba(16, 24, 32, 0.03);
  --shadow-obsidian: inset 0 0 0 1px rgba(255, 255, 255, 0.1), inset 0 1px 0 rgba(255, 255, 255, 0.22), 0 1px 2px rgba(11, 15, 18, 0.24), 0 6px 14px -6px rgba(11, 15, 18, 0.45);

  /* Motion */
  --ease-out: cubic-bezier(0.2, 0.8, 0.2, 1);
  --ease-in: cubic-bezier(0.4, 0, 1, 1);
  --ease-standard: cubic-bezier(0.4, 0, 0.2, 1);
}

:root {
  --dur-instant: 80ms;
  --dur-fast: 120ms;
  --dur-base: 180ms;
  --dur-slow: 240ms;
  --dur-enter: 280ms;
  --obsidian-bg: radial-gradient(120% 140% at 50% -10%, #5a6068 0%, #2a3036 45%, #161b20 100%);
  --obsidian-bg-hover: radial-gradient(120% 140% at 50% -10%, #6a7078 0%, #323840 45%, #1b2026 100%);
  --sky-bg: linear-gradient(180deg, #c7e0fc 0%, #dfebf9 55%, #f7f7f7 100%);
  --sidebar-w: 264px;
  --rail-w: 72px;
  --header-h: 64px;
  color-scheme: light;
}

html { font-family: var(--font-sans); color: var(--color-fg); background: var(--color-shell); font-optical-sizing: auto; -webkit-font-smoothing: antialiased; }
::selection { background: rgba(91, 59, 247, 0.16); }
:focus-visible { outline: 2px solid var(--color-ink); outline-offset: 2px; }
@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after { animation-duration: 1ms !important; transition-duration: 1ms !important; }
}
```

Identity colors in data: categories, projects and people store a **palette key** (`"violet"`,
`"emerald"`…), never a hex. Components map the key to `var(--color-id-<key>)`.

---

## 5. Elements

Each element lists anatomy, sizes, variants and states. "Hover/pressed/focus/disabled" always follow
§11 unless the element says otherwise.

### 5.1 `ObsidianButton` (primary)

- Anatomy: [optional 16px icon] + label (`label`, white) + [optional `Kbd` inverse].
- Sizes: md 36 tall, padding 0 16; lg 40 tall, padding 0 20. Radius `pill`.
- Material: Obsidian (§3.1.5). Hover: `--obsidian-bg-hover`. Pressed: translateY(0.5px), outer shadow
  removed, keep the inset rim. Focus: ring as §11. Disabled: `pressed` fill, `fg-4` text, no gradient,
  no shadow. Loading: label replaced by a 14px white spinner (1.5px stroke) with the width locked.
- Max one ObsidianButton per view region (header, dialog footer, capture panel).

### 5.2 `Button` (secondary, ghost, danger)

| Variant | Fill | Border | Text | Hover |
|---|---|---|---|---|
| secondary | `surface` | 1px `line` | `fg` | `hover` fill, border `line-strong` |
| subtle | `subtle` | none | `fg` | `hover-on-subtle` |
| ghost | transparent | none | `fg-2` | `hover` fill, text `fg` |
| danger | `danger` | none | white | darken 6% |

Same sizes as ObsidianButton plus sm (28 tall, padding 0 12, `small` 500 text).

### 5.3 `IconButton`

- Circle. Sizes 36 / 32 / 28. Glyph 18 / 16 / 16.
- Variants: `subtle` (default; `subtle` fill, as in the ref header buttons), `ghost` (transparent;
  used inside tracks and cards), `obsidian` (Obsidian material, white glyph; send, play-like actions),
  `outline` (white fill, 1px `line`; used on `subtle` backgrounds such as the chevron in section cards,
  which is 22px with a 12px glyph).
- Always has a `Tooltip` with the action name and shortcut.

### 5.4 `Kbd`

- Min 22×22, padding 0 6, radius `xs`, `gray-100` fill, 1px `line`, DM Mono 12 `fg-3`.
- Inverse variant (on ink/obsidian): `rgba(255,255,255,0.14)` fill, no border, white 70% text.
- Glyphs: `⌘ ⌥ ⌃ ⇧ ↵ ⎋ /`. Combos render as one Kbd per key with 4px gap.

### 5.5 `SearchField`

- 40 tall, radius `pill`, `surface` fill, 1px `line`, `inset-track` shadow, padding 0 8 0 16.
- Left: placeholder `Search` (`label`, `fg`) as in the ref. Right: `Kbd` `/` in a 24px circle variant.
- In the sidebar the SearchField is a button that opens the Command Palette (§6.15). It is not a live
  input.

### 5.6 `TextInput` and `TextArea`

- 36 tall (md), radius `md` inside cards, `pill` when standalone in a toolbar. `surface` fill, 1px `line`.
- Hover: border `line-strong`. Focus: border `ink-700`, ring `0 0 0 3px rgba(22,29,34,0.08)`.
- Error: border `danger`, helper text `small` `danger-fg` below.
- Labels above inputs use `mono-label` `fg-3`, 6px gap.

### 5.7 `Chip`

Pill, 28 tall, padding 0 10 (0 12 with no leading element), `small` 500 text, gap 6.

| Variant | Leading | Fill / border | Example |
|---|---|---|---|
| `person` | 20px avatar | `surface`, 1px `line` | `◐ Ayşe Kaya` (ref participant chips) |
| `category` | 8px identity dot | `surface`, 1px `line` | `● Work` |
| `project` | 8px identity dot | `surface`, 1px `line` | `● Nuvio` |
| `more` | none | `surface`, 1px `line` | `+2 more` |
| `filter` | optional dot | off: `subtle`, no border · on: identity tint 12%, 1px identity color at 40% | Timeline filters |
| `ai` | 14px `Sparkles` | `surface`, 1px dashed `line-strong` | AI-suggested value not yet confirmed |
| `status` | 8px status dot | status tint, no border, status text color | `● In progress` |
| `due` | 14px `CalendarClock` | `subtle`; overdue: rose tint + `status-blocked-fg` | `Fri, Dec 26` |

Interactive chips (category/project on a note) open a `Menu` to change the value; hover `hover` fill.
A removable chip shows a 14px `X` on hover only.

### 5.8 `Badge`

- Count badge: 18px min circle, `ink` fill, white `caption` text, tabular, padding 0 5 (ref "Actions ③").
- Subtle count: `subtle` fill, `fg-3` DM Mono 12 (used for nav counts so the sidebar stays calm).
- Dot badge: 8px `ink` dot (unread or new AI change).

### 5.9 `Avatar` and `AvatarStack`

- Circle. Photo optional (v1 uses initials). Initials: 1–2 letters, DM Sans 600 at 40% of the size,
  text `fg`, background identity tint 20%, 1.5px inner ring in the identity color at 60%.
- "Me" avatar: `ink` background, white initials.
- AvatarStack: overlap −6px, each with a 2px white ring; after 3 show a `+N` circle (`subtle`, `fg-3`).

### 5.10 `Tooltip`

- `ink` fill, radius `sm`, padding 6 8, white `caption` text, optional inverse Kbd. 600ms delay on first
  show, 0ms while moving between tooltipped controls. Placement default bottom, 6px offset. No arrow.

### 5.11 `Divider`

- Horizontal: 1px `line-subtle`. Vertical in meta rows: 1px × 14px `line`, 12px side margins.

### 5.12 `Spinner` and `Shimmer`

- Spinner: 14/16/20px ring, 1.5px stroke, 25% track, `ink` arc, 700ms linear rotation.
- Shimmer (skeleton and AI pending text): background
  `linear-gradient(90deg, #F2F2F2 0%, #FAFAFA 40%, #F2F2F2 80%)`, 200% size, 1.4s linear infinite.
  Skeleton lines are 10px tall, radius `pill`.

### 5.13 `Checkbox`, `Switch`, `Radio`

- Checkbox: as editor task list (§3.2).
- Switch: 36×22 track, radius pill; off `gray-200`, on `ink`; 18px white knob with `e1`; knob slides
  `dur-base`.
- Radio: 18px circle, 1.5px `line-strong`; on = 1.5px `ink` border + 8px `ink` center dot.

### 5.14 `ResizeHandle`

- 8px invisible hit area centered on the 1px divider. Hover/drag: the divider becomes 2px `gray-300`,
  cursor `col-resize`. Double-click resets the default width.

---

## 6. Components

### 6.1 `Sidebar`

```
┌──────────────────────────────┐
│ ● ● ●                        │ ← traffic lights (macOS overlay), 52px tall drag region
│ ◎ Basquiat             [⇤]   │ ← logo row 40px: 28px mark, wordmark heading 18/600, collapse IconButton ghost 28
│ ┌──────────────────────────┐ │
│ │ Search               (/) │ │ ← SearchField (opens palette)
│ └──────────────────────────┘ │
│ (⌄) Library                  │ ← NavSection: 20px outline chevron circle + mono-label
│  ⬤ All notes           128   │ ← active NavItem (ink chip + pressed pill)
│  🎙 Dictations           24   │ ← `Mic`; only while Wispr Flow is on or dictation notes exist
│  ☑ My tasks             12   │
│  👥 Team                  9   │
│  ⟡ Graph                     │
│ (⌄) Categories          (+)  │
│  ● Personal             41   │ ← category rows: 8px dot instead of icon
│  ● Work                 63   │
│ (⌄) Projects            (+)  │
│  ● Nuvio               150   │
│ (⌄) Team                (+)  │
│  ◐ Ayşe Kaya             3   │ ← 24px avatar + open task count
│                              │
│ ┌──────────────────────────┐ │
│ │ ◐ Ogulcan            (⋮) │ │ ← UserCard pinned to bottom
│ │   ogulcan@…              │ │
│ └──────────────────────────┘ │
└──────────────────────────────┘
```

- Background `shell`; right border 1px `line`.
- Scroll: the nav area between SearchField and UserCard scrolls; top and bottom stay fixed. When the
  list scrolls under them, show a 12px fade (`shell` → transparent) at the edges.
- `NavSection`: 32 tall, `mono-label` `fg-3`, leading 20px outline chevron circle (`outline` IconButton
  style; rotates −90° when collapsed), optional trailing 20px `+` ghost IconButton (hover only, plus
  always visible when the section is empty). Collapsed state persists per section.
- `NavItem`: 40 tall, radius pill, padding 0 12 0 6, gap 10. Leading slot is 30px wide: icon centered
  (default) or, when active, a 30px `ink` circle with a white 16px icon. Label `label` (`fg`, 500;
  active 600). Trailing count: subtle Badge, hidden on hover where a context `Ellipsis` IconButton (28,
  ghost) appears for categories, projects and people.
  - Hover: `hover-on-subtle` fill. Active: `pressed` fill (`#E9E9E9` (M)). Pressed: `gray-250`.
  - Category/project rows: 8px identity dot centered in the 30px slot (active: the dot sits inside the
    ink chip as a 10px dot with a white ring).
  - Person rows: 24px avatar in the slot.
- Drag and drop: notes can be dropped onto a category or project row to reassign. Hovered row shows a
  1.5px dashed `ink` outline, radius pill.
- `UserCard`: 56 tall, radius pill, `surface`, 1px `line`, padding 8 8 8 8; 40px avatar, name `heading`,
  email `small` `fg-3` truncated; trailing 36px `subtle` IconButton `Ellipsis` vertical (opens menu:
  Settings ⌘, · Keyboard shortcuts (opens Settings › Shortcuts) · Quit ⌘Q). Shortcut hints everywhere
  show the user's current keys.
- **Rail mode (72px):** logo mark only; SearchField becomes a 40px `subtle` IconButton; NavItems become
  44px circles centered (active = ink circle 40px with white icon); section labels become 1px
  `line-subtle` dividers of 32px; category/project rows show only dots in 32px circles; people rows
  only avatars; UserCard becomes the 40px avatar. Every rail item has a right-side Tooltip with the label.

### 6.2 `HeaderBar` (spans center and right panel)

- 64 tall, `surface`, bottom 1px `line`, padding 0 24, `data-tauri-drag-region` on empty areas.
- Left: 36px `subtle` IconButton holding the current view icon (ref: document icon), then the
  `Breadcrumb`.
- Right, gap 10: contextual `IconButton`s (subtle, 36): for notes `FileUp` (Export as Markdown) and
  `PanelRight` (toggle right panel ⌘.); for other routes only `PanelRight`. Then the `ObsidianButton`
  (lg 40): "New note" with inverse Kbd `⌘N` on note and library routes; "New task" on My tasks and Team
  (focuses the To do column's QuickAddTask).
- `Breadcrumb`: segments `body-lg` 400 `fg-3` with `/` separators (`fg-4`, 8px margins); the current
  segment is `heading` 600 at 16px `fg` (ref "My Project / **Nuvio App Project**"). Each earlier segment
  is a link (hover `fg`). Max 3 segments; middle segments truncate first.
  - Note: `Work / Nuvio` (category / project); without project: `Work / Untitled note title`.
  - Views: `Library / All notes`, `Library / Dictations` (view icon `Mic`), `Tasks / My tasks`, `Tasks / Team`,
    `Projects / Nuvio`.

### 6.3 `NoteHeader` (top of the center column)

```
Fintech App Redesign                                   ← display, fg; inline editable
[📅] Dec 24, 2026  │  [🕓] 10:42  │  [⚡] Quick capture  ← MetaRow: meta tiles + small fg-3
People   (◐ Ayşe Kaya) (◐ Mert Can) (+2 more)          ← "People" label small fg-3, person chips
Filed    (● Work ▾) (● Nuvio ▾) (✦ AI)                 ← category chip, project chip, AI badge
─────────────────────────────────────────────          ← rule line-subtle
```

- Title: `display`. Empty title shows the AI title in `fg-3` with the `Sparkles` 16px icon at the end
  until the user edits it. Editing a title is inline (contenteditable single-line, Enter commits and
  moves focus to the body).
- Meta row gap: 0 with vertical dividers. Items: created date, time, source (`Zap` capture · `Mic`
  "Dictation · {app}" for Wispr Flow notes, e.g. "Dictation · WhatsApp" · `SquarePen` editor · `Sparkles` AI ·
  `Download` import), and `ShieldOff` "Private" when AI-excluded.
- People row only renders if the note has mentions or AI-detected people.
- Filed row: category chip and project chip are interactive (Menu with search, existing values with
  dots, "New category…"). If the value came from AI and was never confirmed, append an `ai` chip
  "AI" with a tooltip "Filed by AI · click a chip to change". Changing a chip locks it (lock state shown
  as a 12px `Lock` icon inside the chip on hover only).
- Rows have 12px vertical spacing; the rule sits 20px below the last row.

### 6.4 `TabCard` (segmented, center column)

- Outer: `surface`, 1px `line`, radius `xl`, padding 8, `e1` (ref "Summary / Transkrip / Actions").
- Track row (44 tall): tabs on the left, tool IconButtons (ghost 32) on the right: `Search` (find in
  note ⌘F), `SquarePen` (focus editor), `Ellipsis` (note menu: Pin, Private from AI, Move to…, Version
  history, Delete).
- Tab: 36 tall, padding 0 16, radius `md`, `label` `fg` 500. Active: `subtle` fill, 600 weight. Inactive
  hover: `hover`. The active fill slides between tabs (`spring-soft`).
- Tabs for a note: **Note** · **Summary** · **Tasks** + count Badge (count = open AI-extracted action
  items).
- Content area: 8px below the track. Note tab content is the editor directly on white (no inner card)
  with padding 8 12. Summary and Tasks tabs contain `SectionCard`s stacked with 12px gaps.

### 6.5 `SectionCard` (accordion)

- `subtle` fill, 1px `line`, radius `lg`, overflow hidden (ref "Meeting Overview").
- Header 48 tall, padding 0 16: ink-dot icon (20px), title `heading`, trailing 22px `outline` chevron
  IconButton. Whole header toggles. Optional trailing meta before the chevron (`small` `fg-3`, e.g.
  "Updated 2m ago") and an optional ghost 28 IconButton (`RefreshCw` "Regenerate").
- Body: `sunken` (`#FAFAFA` (M)) or `surface` fill with a 1px `line-subtle` top border, padding 14 16 16,
  `body` `fg-2`. Bulleted content uses the ◆ diamond bullets (6px ink), 10px gap, 6px between items.
- Long content clamps at 6 lines with a trailing `Read more…` link in `label` `fg` 600 (ref "Read
  More...").

### 6.6 `FolderTabs` (right panel)

- Track: `subtle` fill, radius `xl` top corners, height 48, three equal tabs (ref "Comments / Ask AI /
  Keyword").
- Tab: icon 16 + `label`. Inactive `fg-3` with outline icon; hover `fg-2`.
- Active tab: `surface` fill shaped as a folder tab (radius `lg` on top corners, merges into the content
  card below with no border between them), `fg` 600, filled-weight icon (stroke 2), and a 2px `ink`
  underline 8px below the label spanning the label width + 8px, radius pill (ref "Comments").
- Tabs: **Graph** (`Waypoints`) · **Ask AI** (`Sparkles`) · **Links** (`Link2`).
- Content card below: `surface`, 1px `line` on left/right/bottom, radius `xl` on bottom corners,
  fills the remaining height.

### 6.7 `AICommandBar` (bottom of the center column)

```
          ┌ AI activity bar (2px, identity segments, only while running) ┐
╭──────────────────────────────────────────────────────────────────────────╮
│ ✦  Ask AI to edit, organize, or act on this note…              [⌘J] (↑) │
╰──────────────────────────────────────────────────────────────────────────╯
   (Summarize) (Extract tasks) (Find related) (Rewrite clearer) (Translate)   ← suggestion chips on focus
```

- Floating, centered in the center column, width `min(720px, column − 64px)`, 24px above the bottom.
  A 64px gradient (`surface` 0% → 100%) sits behind it so text scrolls under softly.
- Pill, min 52 tall, `surface`, 1px `line`, `e2`. Padding 6 6 6 16. Leading `Sparkles` 18 `fg`.
  Input `body-lg`; multi-line up to 5 lines (radius becomes `xl` when it grows past one line).
  Trailing inverse-less `Kbd ⌘J` (hidden once typing) and a 40px `obsidian` IconButton `ArrowUp`
  (disabled `pressed` fill until there is text).
- Focus: border `ink-700`, ring `0 0 0 4px rgba(22,29,34,0.06)`; suggestion chips (`subtle` chips with
  14px icons) fade in above the bar, 8px gap, max one row, horizontally scrollable.
- While the AI runs: the AI activity bar (§9.3) runs along the top inner edge; the send button becomes a
  `Square` stop button.
- Results render in an `AIResponseCard` that rises above the bar (§6.8).

### 6.8 `AIResponseCard` and `ProposedChange`

- Card above the command bar: `surface`, 1px `line`, radius `xl`, `e3`, max height 50% of the column,
  internal scroll, width = command bar width.
- Header: ink-dot `Sparkles` + "AI" `heading` + `small` `fg-3` model/time; trailing ghost `X`.
- Body: streamed markdown answer in `body-lg`.
- Actions list: each `ProposedChange` is a row (min 48 tall, radius `lg`, `subtle` fill, padding 10 12):
  leading 28px `outline` icon circle (icon per tool: `SquarePen` edit, `SquareCheckBig` task, `Link2`
  link, `Shapes` category, `FolderKanban` project, `FilePlus2` new note), title `label`, detail `small`
  `fg-3` (e.g., "Assign to @ayse · due Fri"). Trailing state:
  - auto-applied: `status` chip "Applied" (done colors) + ghost `Undo2` button;
  - needs review: secondary sm "Review" + ObsidianButton sm "Apply";
  - undone: `small` `fg-4` "Undone", row at 60% opacity.
- Body rewrite review opens `DiffView` inline: removed text `danger` 10% background with line-through
  `danger-fg`; added text emerald 12% background `status-done-fg`; unchanged text `fg-2`; gutter shows
  `−`/`+` in DM Mono `fg-3`.
- Footer when there are pending changes: secondary "Discard all", ObsidianButton "Apply all".

### 6.9 `Graph` panel

Full spec in §10.1. Chrome:

- Canvas card fills the Graph tab content, padding 0, `surface` with a dot grid: 1px `gray-150` dots
  every 24px.
- Top-left floating controls (12px inset): segmented toggle `Local | Global` (track `subtle` pill 32
  tall, active `surface` pill with `e1`), then `Filter` subtle IconButton 32 (opens `GraphFilterPopover`).
- Top-right: `Search` ghost 32 (inline search field slides open to 200px), `Maximize2` (open full Graph
  view).
- Bottom-right: zoom group: vertical pill (`surface`, 1px `line`, `e1`) with `Plus`, `Minus`, `Scan`
  ghost 28 buttons separated by `line-subtle` hairlines.
- Bottom-left: legend pills (dark glass tags) for visible hub types: `● Projects 6 · ◐ People 9`.
- `GraphFilterPopover` (e2, radius lg, 280 wide): sections with `mono-label` headings: **Show**
  (switches: Notes, Projects, People, Categories, Topics), **Categories** (filter chips), **Time**
  (segmented: 7d · 30d · 90d · All), **Depth** (Local mode only: 1 · 2 · 3).

### 6.10 `AskAIPanel` (Ask AI tab)

```
Scope: (● This note ▾)                         [New chat]
──────────────────────────────────────────────────────────
◐ You                                         2 min ago
  What did we decide about the Nuvio pricing in Nov?

✦ Basquiat AI                                 1 min ago
  In the Nov 12 sync you agreed on a usage-based tier… [1] [2]
  ┌ [1] ● Nuvio pricing sync · Nov 12 ┐ ┌ [2] ● Pricing notes · Nov 3 ┐
  (Copy) (Save as note) (Create task)
──────────────────────────────────────────────────────────
╭ Ask about your notes…                              (↑) ╮
╰──────────────────────────────────────────────────────╯
```

- Scope selector: `Chip` with menu: This note · This project (when the note has one) · Everything ·
  pick a project · pick a person.
- Messages follow the comment layout (§6.18): 28px avatar (user) or 28px `ink` circle with white
  `Sparkles` (AI), name `heading`, time pill `caption` on `subtle` (ref "3 min ago"), body `body` `fg`
  (AI answers `body-lg`).
- Citations: inline `[n]` markers render as 18px `subtle` circles with DM Mono 11 numbers; hover shows
  the source card. Under the answer, citation cards: `surface`, 1px `line`, radius `md`, padding 8 10,
  category dot + title `label` + date `small` `fg-3`; click opens the note in the center column.
- Answer actions: subtle sm Buttons with icons: Copy, Save as note, Create task.
- Tool progress while answering: a `small` `fg-3` line with a 14px spinner: "Searching notes for
  'pricing'…", "Reading 4 notes…". Collapses into "Read 6 notes" (expandable list) when done.
- Composer: pill input like the AICommandBar (without suggestion chips), docked at the bottom with 16px
  padding; Enter sends, ⇧Enter newline.

### 6.11 `LinksPanel` (Links tab)

- Three SectionCards: **Linked mentions** (backlinks via wikilinks), **Related by AI** (with the AI reason
  as `small` `fg-3` under each title), **Same project** (latest 10).
- Row: 44 tall, radius `md`, hover `hover`; category dot, title `label`, date `small` `fg-3` right
  aligned. Row actions on hover: ghost `Link2` "Insert link", ghost `X` "Not related" (AI rows only).

### 6.12 `NoteRow` (timeline item)

```
● Nuvio pricing sync                                       10:42
  Agreed on usage-based tier; Ayşe drafts the proposal by…  ◐◐ +1
  (● Work) (● Nuvio) (✦ Organizing…)
```

- Height auto (≈ 92), padding 14 16, radius `lg`, gap 6 between lines. Default transparent on `surface`;
  hover `hover`; selected `subtle` fill + 1px `line`.
- Line 1: 8px category dot, title `heading` (AI title in `fg-2` with a 12px `Sparkles`), time
  `mono-num` `fg-3` right.
- Line 2: snippet `body` `fg-2`, 2 lines max, AvatarStack (20px) right.
- Line 3: small chips (24 tall variant): category, project, `ai` state chip while pending: "Organizing…"
  with shimmer text; failed: `status` blocked colors "AI failed · Retry".
- Mouse: a click anywhere on the row opens the note, except on "AI failed · Retry".
- Keyboard: ↑/↓ moves selection, Enter opens, ⌫ moves to trash (with Undo toast).

### 6.13 `DayGroupHeader`

- Sticky, 36 tall, `surface` with 92% opacity + `backdrop-filter: blur(8px)`, `mono-label` `fg-3`:
  "Today · Wed Dec 24", "Yesterday", then "Mon, Dec 22", then "December 2026" month groups for items
  older than 30 days. Trailing count DM Mono `fg-4`.

### 6.14 Kanban: `Board`, `Column`, `TaskCard`, `QuickAddTask`

- `Column`: 300 wide, `subtle` fill, radius `xl`, padding 8, full height with internal scroll.
  Header 44 tall: 8px status dot + `mono-label` `fg-2` name + subtle count badge; trailing ghost 28 `Plus`
  and `Ellipsis`. Empty column: dashed 1.5px `gray-250` rounded `lg` drop zone, 120 tall, `small` `fg-4`
  "Drop tasks here".
- `TaskCard`: `surface`, 1px `line`, radius `lg`, padding 12 14, `e1`, gap 8.
  - Row 1: title `label` `fg` (2 lines max). A priority flag (14px) before it when not "normal":
    urgent `id-rose`, high `id-tangerine`, low `gray-400`.
  - Row 2 (chips 24 tall): due chip, project chip, stale chip (warning status colors, `Clock3` 14,
    "Stale 9d", Team board only, PRODUCT F12), source note link (`NotebookText` 14 + truncated note
    title, `small` `fg-3`, click opens note), updates count (`MessageSquare` 14 + number).
  - Team board cards add the assignee avatar (24) on the right of row 1 (status board) or a status chip
    (person board).
  - Done cards: title `fg-3` with line-through `gray-300`, chips at 70% opacity.
  - Hover: border `line-strong`. Selected (keyboard): ring 2px `ink` offset 1.
  - Dragging: scale 1.02, rotate 1.5°, `e2`, cursor grabbing; origin slot shows a placeholder: dashed
    1.5px `gray-250`, radius `lg`, same height.
- `QuickAddTask`: at the top of each column; ghost row "+ Add task" `small` `fg-3`; click turns it into a
  TaskCard-shaped input (`surface`, 1px `ink-700` border) with the same live parsing chips as Quick
  Capture task mode (§7.3.3). Enter creates, Esc cancels.
- `PersonColumnHeader` (team "By person" mode): 72 tall card inside the column top: 32px avatar, name
  `title`, role `small` `fg-3`, stats line DM Mono 12: `4 open · 1 blocked · 1 overdue` (overdue in
  `status-blocked-fg`).
- `TaskDetailSheet`: opens on card click as a right-side overlay sheet inside the main window (480 wide,
  `surface`, radius `xl` left corners, `e3`, slides in `dur-slow`). Content: title (`title-lg`,
  editable), property rows (mono-label keys left 96px, values right: Status, Assignee, Due, Priority,
  Project, Source note), description editor (`body-lg`), Updates thread (§6.18) with a composer at the
  bottom.

### 6.15 `CommandPalette`

- Centered overlay, 640 wide, top 18% of the window, `surface`, radius `xl`, `e3`; backdrop
  `rgba(11,15,18,0.12)`.
- Input row 56 tall: `Search` 18 `fg-3`, input `body-lg`, trailing Kbd `esc`.
- Results grouped with `mono-label` headers: **Notes** (FTS matches with highlighted terms: `fg` 600 on
  `id-amber` 22% background, radius 4), **Tasks**, **Projects & people**, **Commands**.
- Row 44 tall, radius `md`, active row `subtle` fill; leading icon/dot, title `label`, secondary
  `small` `fg-3`, trailing Kbd for commands.
- Footer 36 tall, `line-subtle` top border: `↑↓ navigate · ↵ open · esc close` in `caption` `fg-4`
  with inline Kbds.

### 6.16 `Menu` / `Popover`

- `surface`, 1px `line`, radius `lg`, `e2`, padding 6, min width 200.
- Item 34 tall, radius `sm`, padding 0 10, gap 10, 16px icon `fg-2`, `label` `fg`, trailing Kbd or
  check. Highlighted: `subtle`. Destructive item: `danger-fg` text and icon.
- Separator: 1px `line-subtle`, 6px vertical margin. Group label: `mono-label` `fg-4`, 28 tall.
- Searchable menus (category/project pickers) start with a 32px borderless input and filter as you type;
  the last item is "Create '<query>'" with a `Plus` icon.

### 6.17 `Dialog` and `SettingsSheet`

- Dialog: centered, width 480 (sm) / 720 (lg), `surface`, radius `xl`, `e3`, padding 24; title `title`,
  description `body` `fg-2`; footer right-aligned, 10px gap, primary = ObsidianButton.
- Backdrop: `rgba(11,15,18,0.18)` + `backdrop-filter: blur(2px)`; enter fade `dur-base`, panel scale
  0.98→1 `dur-enter`.
- SettingsSheet: lg dialog (720×600) with a 200px left list (NavItem style, no ink chips; active =
  `pressed` pill) and a right content pane. Header strip 96px tall with the **Sky** material and the
  section title in `title-lg`.

### 6.18 `UpdateThread` (comment pattern)

- Row: 28px avatar, then a column: name `heading` + time pill (`caption` `fg-3` on `subtle`, radius
  pill, padding 2 8) right-aligned; body `body` `fg-2` with **bold** spans in `fg` 600 (ref "user
  trust"). 16px between rows. Replies indent 40px with a 1px `line` elbow connector from the parent
  avatar (ref thread line).
- System entries (status changes): 20px `outline` icon circle + `small` `fg-3` text "Moved to
  **In progress**" + time pill.

### 6.19 `Toast`

- Bottom-center, 24px from the window bottom (above the AI command bar when present), `ink` fill,
  radius `md`, padding 10 12 10 14, white `label`; leading 16px icon (`Check` in emerald for success,
  `CircleAlert` in amber); trailing text button "Undo" (`label` 600, white, underline on hover) and
  inverse Kbd `⌘Z`. Auto-dismiss 5s (8s with Undo). Stack max 3, newest at the bottom.

### 6.20 `IdentityBar` (distribution bar)

- Our version of the ref speaker timeline. 6px tall, radius pill, segments in identity colors separated
  by 2px gaps, each segment radius pill. Width = available width.
- All notes header: share of notes per category in the current filter. Hover a segment: tooltip
  "Work · 63 notes (49%)"; click filters.
- Project page: share of notes per person mentioned.

### 6.21 `EmptyState`

- Centered column, max 360 wide. Art: a 160×110 rounded `xl` card filled with the **Sky** material, with
  a small white rounded card floating in it (a miniature of the app motif), `e2`.
- Title `title`, body `body` `fg-2`, one primary action (ObsidianButton) and an optional Kbd hint.
- Copy examples in §13.

### 6.22 `Banner`

- Inline, full width of its container, radius `lg`, padding 10 14, tint background of its status,
  16px icon, `small` text, optional trailing sm Button. Used for: no API key, offline, AI quota/rate limit.

---

## 7. Layout patterns

### 7.1 Main window

```
┌────────────┬──────────────────────────────────────────────────────────────────────────────┐
│ ● ● ●      │ [▤] Work / Nuvio pricing sync          [⇪] [🔗] [▥]  (■ New note ⌘N)         │ 64 HeaderBar
│ ◎ Basquiat ├─────────────────────────────────────────────┬────────────────────────────────┤
│ [Search /] │  Nuvio pricing sync                         │ ┌ Graph │ Ask AI │ Links ─────┐ │
│            │  📅 Dec 24 │ 🕓 10:42 │ ⚡ Quick capture       │ │ [Local|Global] [⚲]   [⌕][⤢]│ │
│ Library    │  People (◐ Ayşe) (◐ Mert)                    │ │      ●───◉ Nuvio           │ │
│ ⬤ All notes│  Filed  (● Work ▾) (● Nuvio ▾)               │ │   ●──╱  ╲──●   ◐ Ayşe       │ │
│ ☑ My tasks │  ─────────────────────────────────────────   │ │     ●    ●──●               │ │
│ 👥 Team    │  ┌ Note │ Summary │ Tasks ③      ⌕ ✎ ⋯ ┐     │ │                    [+]     │ │
│ ⟡ Graph    │  │ Editor text…                         │     │ │ ● Projects 6 ◐ People 9[−] │ │
│ Categories │  │                                      │     │ │                    [⛶]     │ │
│ ● Personal │  └──────────────────────────────────────┘     │ └────────────────────────────┘ │
│ ● Work     │   ╭ ✦ Ask AI to edit, organize…    ⌘J (↑) ╮  │                                │
│ ◐ Ogulcan ⋮│   ╰─────────────────────────────────────╯   │                                │
└────────────┴─────────────────────────────────────────────┴────────────────────────────────┘
   264 shell        center: flex, min 520, surface                right: 440 (360–640), surface
```

- Tauri window: `titleBarStyle: "Overlay"`, `hiddenTitle: true`; traffic lights at x=20, y=22. The
  sidebar reserves a 52px drag region on top. In rail mode the 72px rail fits the traffic lights.
- The content region (header + center + right) is one `surface` sheet. Center and right are separated
  by a 1px `line` divider with a `ResizeHandle`.
- The right panel is a padded area (20px) holding the FolderTabs card, like the ref's right column.
- **Collapse controls:** ⌘\ toggles sidebar expanded ↔ rail. ⌘. toggles the right panel (hidden ↔
  shown). Both states persist.
- **Window width rules:**

| Window width | Behavior |
|---|---|
| ≥ 1280 | All three regions inline |
| 1000–1279 | Right panel becomes an overlay sheet (440 wide, `e3`, radius `xl` left corners) opened by ⌘. or the header button; sidebar auto-switches to rail if the center would go below 520 |
| < 1000 | Not allowed (min window width) |

### 7.2 Center column modes

The center column shows one of these, chosen by the sidebar route:

| Route | Center | Right panel default |
|---|---|---|
| All notes / category / project / person | Timeline list (§8.1) | Graph, Global, current filter highlighted |
| Note | Note view (§8.2) | Graph, Local (depth 2) around the note |
| My tasks | Board (§8.3); right panel hidden by default to give the board width | — |
| Team | Board (§8.4); right panel hidden by default | — |
| Graph | Full graph spans center + right (§8.5) | — |

Navigating from a list to a note pushes history; ⌘[ / ⌘] and the mouse back button navigate.

### 7.3 Quick Capture panel

#### 7.3.1 Window

- Separate borderless Tauri window: `transparent: true` (requires `macOSPrivateApi: true`), `decorations:
  false`, `alwaysOnTop: true`, `skipTaskbar: true`, `visibleOnAllWorkspaces: true`, `resizable: false`,
  `shadow: false` (we draw our own). **No window effect**: macOS vibrancy fills the whole window, so with the
  shadow margin it showed as a gray box around the card. Everything outside the card is fully transparent
  and a click there dismisses the panel.
- Position: horizontally centered on the screen that holds the mouse cursor, top edge at 22% of that
  screen's height. Width 640 + 48px transparent margin on all sides for the shadow.
- Created hidden at app launch; shortcuts show it. Hidden on Esc, on save, and on blur.

#### 7.3.2 Note mode

```
╭─────────────────────────────────────────────────────────────╮
│  ( Note │ Task )                                    esc     │ ← glass track segmented, 32 tall
│                                                             │
│  Write or dictate a thought…                                │ ← body-lg 17/28 editor, auto-focus
│                                                             │
│                                                             │
│  (◐ Ayşe) (# pricing)                                       │ ← live chips for @mentions/#tags
│  ✦ AI will title and file this            (■ Save  ⌘↵)      │ ← caption fg-3 · ObsidianButton md
╰─────────────────────────────────────────────────────────────╯
```

- Card: **Cool glass** material, radius `2xl`, `e3`, padding 16 20 16 20.
- Segmented: `glass-track` pill, tabs 28 tall, active = `rgba(255,255,255,0.85)` pill with `e1`. Tab key
  toggles modes. Right side: Kbd `esc` (glass variant: `rgba(255,255,255,0.6)` fill).
- Editor: 17/28 (slightly larger than main editor for dictation readability), `fg`, transparent
  background, min 3 lines, grows to 12 lines then scrolls. Markdown shortcuts supported (lists, `[[`,
  `@`). Placeholder `fg-4`.
- Footer: left `caption` `fg-3` with `Sparkles` 14, then a `filter` Chip "Private" with a 14px
  `ShieldOff` icon (off: `glass-track` fill; on: `ink` fill, white text; ⌘⇧L toggles; when on, the
  caption reads "Private · not sent to AI"); right ObsidianButton "Save" + inverse Kbds `⌘ ↵`.
- Save feedback: the card content cross-fades to a centered dark glass tag "✓ Saved" (or "✓ Added to
  My tasks" / "✓ Added to {Name}'s tasks" in Task mode) for 450ms, then the window exits.

#### 7.3.3 Task mode

```
╭─────────────────────────────────────────────────────────────╮
│  ( Note │ Task )                                    esc     │
│  ○  @ayse prepare Q1 pricing proposal fri !high             │ ← 20/28 single line, 20px hollow check circle
│  ┌─────────────────────────┐                                │
│  │ ◐ Ayşe Kaya   @ayse     │ ← mention autocomplete (e2 menu, glass-tinted surface)
│  │ ◐ Ayhan Er    @ayhan    │
│  │ + Add “ay…” to team     │
│  └─────────────────────────┘                                │
│  → (◐ Ayşe Kaya) (📅 Fri, Dec 26) (⚑ High) (● Nuvio)          │ ← parsed chips, each removable
│  Goes to Team board                        (■ Add task ↵)    │
╰─────────────────────────────────────────────────────────────╯
```

- Input: `text-[20px]/[28px]` 500. Parsed tokens are highlighted inline: `@mention` as a person chip
  look (subtle tint), dates and `!priority` with a 1px dotted underline `fg-3`.
- Destination line: "Goes to My tasks" or "Goes to Team board · Ayşe Kaya", `caption` `fg-3`, with the
  destination icon.
- Enter submits (single line); ⌘Enter also works.

### 7.4 Full Graph view

- Spans center + right regions under the HeaderBar. Controls as §6.9 but larger: segmented 36 tall, a
  persistent left filter column (240 wide, `subtle`, radius `xl`, 16px inset) replacing the popover.
- Clicking a note node opens a **preview card** floating next to the node (320 wide, `surface`, radius
  `lg`, `e2`): title, date, category/project chips, summary 3 lines, buttons "Open" (subtle sm) and
  "Ask AI about this" (ghost sm).

### 7.5 Onboarding (first launch)

- Full-window Sky material background with one centered glass card (520 wide, Cool glass, radius `2xl`).
- Steps (dots indicator at bottom, 6px dots, active `ink` 16px pill):
  1. Welcome: logo mark 56px, `display` "Your notes, organized for you", body, ObsidianButton "Get started".
  2. Shortcuts: two rows showing `⌃⌥N` "Quick note" and `⌃⌥T` "Quick task" with large Kbds (32 tall);
     "Try it now" live test that turns each row's leading circle into an emerald check when pressed.
  3. AI: Anthropic API key input (password field + "Paste" button), helper text about what is sent;
     secondary "Skip for now".
  4. Team: add team members (name + handle rows, `+ Add person`), "Skip".

---

## 8. Screen specs

### 8.1 All notes (timeline)

- Header block (inside the center column, padding 28 32 16): `title-lg` "All notes" + `mono-num` count
  `fg-3`; right: segmented sort (Newest | Oldest) and a `Filter` subtle IconButton. Below: IdentityBar
  (12px gap) and the active filter chips row (category, project, person, source, date range; each
  removable; "Clear" ghost sm).
- List: DayGroupHeaders + NoteRows. Virtualized (rows have measured heights).
- Category, project and person pages reuse this screen with a different header:
  - Category: 28px dot + name `title-lg` + description `body` `fg-2` (editable inline) + count.
  - Project: name + status chip + a **Project brief** SectionCard (AI summary of the project, regenerate
    button, "Updated 3h ago") above the list; IdentityBar shows people distribution.
  - Person: 40px avatar + name + role; tabs (FolderTabs style but inline) "Notes · Tasks".
- Empty: EmptyState "No notes yet" (§13).

### 8.2 Note view

- Order top to bottom: NoteHeader (§6.3) → TabCard (§6.4) → bottom spacer → AICommandBar (floating).
- Autosave indicator: in the HeaderBar breadcrumb area, after the current segment, a `caption` `fg-4`
  "Saved" fades in for 1.2s after each save; "Saving…" while pending > 400ms; "Offline – saved locally"
  is never needed (all saves are local).
- AI status inline: when classification runs, the Filed row shows an `ai` chip "Organizing…" with
  shimmer; on completion the category/project chips appear with a `dur-base` fade and a one-time 1.2s
  soft violet glow ring (`0 0 0 3px rgba(91,59,247,0.18)`) to draw the eye.
- Summary tab sections: **Summary** (`FileText`), **Key points** (`ListChecks`), **AI insight**
  (`Lightbulb`, optional), **Related** (`Link2`, top 3 AI links). Generated content gets the ink-dot
  icons per §3.7.
- Tasks tab: AI-extracted action items as rows (`ProposedChange` look): title, hints (assignee, due),
  actions: "Add to my tasks" / "Assign to @x" (ObsidianButton sm when assignee present) / ghost `X`
  dismiss. Converted items show a "Task created" status chip and link.

### 8.3 My tasks

- Header: `title-lg` "My tasks" + count; right: filter chips (Project, Due: Overdue/Today/This week) and
  segmented view toggle (Board | List). List view = grouped rows by status using NoteRow density.
- Board: columns To do · In progress · Blocked · Done, horizontally scrollable with 24px side padding.
  Done shows the last 7 days; a footer button "Show 23 older" expands.

### 8.4 Team

- Header: `title-lg` "Team" + AvatarStack of team members; right: segmented "By status | By person",
  person filter chips (avatars with names, multi-select), "Manage team" ghost sm (opens Settings › Team).
- By status: same columns as My tasks; cards show assignee avatars.
- By person: one column per team member (PersonColumnHeader at top), cards sorted by status (in
  progress, blocked, to do, then done collapsed) and by due date. A final narrow "Unassigned team"
  column does not exist: team tasks always have an assignee.
- Overdue cards get a 3px rose left accent bar inside the card (radius matches the card).

### 8.5 Graph (full)

- Per §7.4. Default mode Global, all time, hubs: Projects + People on, Categories off, Topics off.

### 8.6 Ask AI (full context)

- Lives in the right panel only (no separate route). ⌘⇧J opens the right panel on the Ask AI tab with
  focus in the composer and scope = current note/project, else Everything.

### 8.7 Settings

Sections in the SettingsSheet left list:

| Section | Content |
|---|---|
| General | Launch at login (Switch), Show in menu bar (Switch), Default view on open |
| Shortcuts | "Anywhere on your Mac" (Quick note, Quick task) then In Basquiat · Navigate · Note groups of recorder rows: label left, recorder pill right (click → "Press keys…" → Kbds; error inline under the row naming the conflict), ghost 28 `RotateCcw` reset beside a customized row. "Built in" list of fixed keys. Ghost sm "Reset all shortcuts" at the bottom when anything is customized |
| AI | API key (masked field, Test button with status chip), Fast model and Smart model selects, Auto-organize new notes (Switch), Usage this month (DM Mono numbers: tokens in/out, estimated cost) |
| Categories | Reorderable list (drag handle `GripVertical`), each row: color dot (opens palette picker of 8 swatches, 24px circles, selected = ink ring), name, description input ("Tell the AI what belongs here"), notes count, archive button |
| Team | People list with avatar, name, handle, role, team member switch, color; "Add person" |
| Wispr Flow (`Mic`) | Connection: status line `body` `fg-2` ("Connected · last dictation 3 min ago" / "Wispr Flow not found…"; unreadable history = danger Banner with the error in DM Mono), Switch "Save every dictation as a note". Apps (shown once history is read): Checkbox per app (name) with its dictation count right-aligned in DM Mono `fg-3`, sorted by count; help text on privacy. Earlier dictations (while on and any exist): count line + secondary Button "Import N earlier dictations" → Dialog with Cancel / ObsidianButton "Import"; progress "Importing 12 of 40…" in the count line |
| Data | Database location (path in DM Mono + "Reveal in Finder"), Backups (last backup time, "Back up now"), Export all as Markdown |

### 8.8 Menu bar

- Template tray icon (monochrome, 18pt) shaped like the logo mark. Menu: New note ⌃⌥N · New task ⌃⌥T
  (showing the user's current global shortcuts) · Open Basquiat · separator · Settings… · Quit Basquiat
  ⌘Q. Native menu; no custom styling.

### 8.9 Logo and app icon

- Mark: a 28px circle: 3.5px `ink` ring, white interior, a 9px `ink` dot offset to the upper right
  (one graph node orbiting another), and a 6px `id-violet` dot with a white 1.5px ring at the lower left.
- Wordmark: "Basquiat" DM Sans 600 18px, -0.01em.
- App icon (1024): macOS squircle; background **Sky** gradient; centered white rounded card (radius 18%
  of its width, `e2`-like soft shadow) holding the mark at 46%.

### 8.10 Empty and edge states (copy in §13)

| Where | State |
|---|---|
| All notes, no notes | EmptyState with ⌃⌥N Kbd hint and "New note" button |
| Dictations, none | EmptyState "No dictations yet" + secondary "Wispr Flow settings" |
| Filter with no results | Compact (no art): "Nothing matches these filters" + "Clear filters" |
| Note, AI disabled or no key | Summary tab: Banner (warning tint) "Add an Anthropic API key to get summaries" + "Open settings" |
| Graph, < 3 nodes | Centered `small` `fg-3` text over the dot grid: "Your graph grows as you write. Notes about the same project or person connect automatically." |
| Ask AI, no key | Composer disabled; Banner as above |
| Boards, no tasks | Column drop zones + header hint "Press ⌃⌥T anywhere to add a task" |
| Team, no members | EmptyState "Add your team" + "Add person" |

---

## 9. AI visual language

### 9.1 Marking AI content

- Anything AI wrote or decided carries the `Sparkles` glyph until the user confirms or edits it:
  AI titles (icon after the title), AI-filed chips (`ai` chip), summary sections (ink-dot headers), AI
  links (in Links panel and as dashed edges in the graph).
- Confirming happens implicitly when the user edits or changes the value.

### 9.2 States

| State | Visual |
|---|---|
| Queued/organizing | `ai` chip "Organizing…" with shimmer text |
| Streaming answer | Text appears token by token; a 2px `ink` caret blinks at the end (1s) |
| Tool step | `small` `fg-3` line with spinner (Ask AI) |
| Applied | `status` done chip "Applied" + Undo |
| Failed | `status` blocked chip "AI failed" + "Retry"; error detail in tooltip |
| Off for this note | `ShieldOff` "Private" meta item; summary tab shows a quiet notice |

### 9.3 AI activity bar

- A 2px bar along the top inner edge of the AICommandBar or the Ask AI composer while a request runs.
- Content: the IdentityBar segments (violet, emerald, tangerine, fuchsia, azure) at 100% saturation, 200%
  width, sliding left at 1.6s per cycle, with a 30% transparent fade at both ends. It echoes the
  ref's speaker timeline. Reduced motion: static segments pulsing opacity 0.5↔1.

### 9.4 Tone

- The AI speaks as "Basquiat AI" in plain, short sentences. It never uses exclamation marks or
  emojis. It answers in the language of the question.

---

## 10. Data visualization

### 10.1 Knowledge graph rendering

Renderer: `react-force-graph-2d` (canvas). Read token values once with `getComputedStyle` and pass them
into the canvas painters; re-read when tokens change.

**Nodes**

| Type | Radius | Fill | Stroke | Label |
|---|---|---|---|---|
| Note | 3.5 (4.5 if pinned) | category identity color | none; current note: 2px white ring + 1.5px `ink` outer ring, radius 6 | Hidden until zoom ≥ 1.6 or hover; `caption` `fg-2` text below, max 24 chars |
| Project hub | 8 + 2.2·√(notes), max 26 | project identity color | 2.5px white ring | Always: dark glass tag above the node: dot + name + count |
| Person hub | 7 + 1.6·√(notes), max 20 | white | 1.5px `ink`; initials inside (DM Sans 600, 0.8·r) | Dark glass tag (on hover and zoom ≥ 1.2) |
| Category hub (off by default) | 10 + 1.8·√(notes), max 24 | identity tint 20% | 2px identity color | Dark glass tag |
| Topic (off by default) | 4 | `gray-300` | none | `caption` `fg-3` `#topic` |

**Edges**

| Kind | Style |
|---|---|
| note → project/person/category/topic | 0.75px `gray-250`, alpha 0.8 |
| wikilink note → note | 1px `gray-400`, alpha 0.9, small arrow (3px) toward target at 0.9 of the length |
| AI-related note ↔ note | 1px `gray-300`, dashed [3, 3] |

**Interaction**

- Hover a node: the node and its 1-hop neighbors keep full opacity; others fade to 0.12 (edges to
  0.06) over `dur-base`. Highlighted edges switch to `ink` at 1px.
- Click: note → opens the note (center); hub → opens the project/person/category page. ⌘click on a note:
  open preview card without navigating.
- Drag a node: pins it while dragging; release unpins (Obsidian behavior).
- Search: matching nodes get a 2px `id-amber` ring and the camera fits them.
- Local mode: BFS from the current note to depth N (default 2) through all edge kinds; the current note
  is centered on load (`centerAt`, 400ms).
- Physics: `d3AlphaDecay 0.03`, `d3VelocityDecay 0.35`, charge `-38` (hubs `-140`), link distance 34
  (note–hub) / 60 (note–note), collide radius = node radius + 2. Cooldown 4s, then freeze. Cache node
  positions in memory per mode so reopening the tab does not reshuffle.
- Performance: render up to 5,000 nodes at ≥ 50 fps on an M1. Above 1,500 nodes, hide note labels
  entirely and skip edge alpha blending.
- Accessibility: the canvas has `aria-hidden`; the Links tab is the accessible equivalent. Keyboard:
  when the canvas is focused, Tab cycles hubs, Enter opens.

### 10.2 IdentityBar

- See §6.20.

---

## 11. Interaction states (global rules)

| State | Rule |
|---|---|
| Hover | Fill steps one level darker (`surface → hover`, `subtle → hover-on-subtle`); `dur-fast`. Text never changes weight on hover |
| Pressed | One more step (`pressed`) or for obsidian translateY 0.5px; `dur-instant` |
| Focus-visible | 2px `ink` outline, 2px offset, matching the element's radius. Never removed. Inside glass: same ink outline |
| Disabled | 40% opacity for icons; `fg-4` text; `pressed` fill for filled buttons; `cursor: not-allowed`; still focusable when it has a tooltip explaining why |
| Selected (lists) | `subtle` fill + 1px `line` |
| Drag over target | 1.5px dashed `ink` outline, radius of the target, plus `subtle` fill |
| Loading | Skeleton shimmer in place of content; never a full-screen spinner. Keep layout dimensions stable |
| Error (field) | `danger` border + helper text |
| Error (region) | Banner in the region with Retry |
| Optimistic updates | Local writes render immediately; there is no pending visual for local DB writes |

Cursor: default arrow on buttons (macOS convention, not pointer hand), text cursor in editors, `grab` on
draggable cards, `col-resize` on resize handles. Links in note bodies use the pointer hand.

---

## 12. Accessibility

- Contrast: text ≥ 4.5:1 (`fg-2` 7.3:1, `fg-3` 5.2:1 on white; `fg-3` on `subtle` 4.9:1). `fg-4` is only
  for placeholders and disabled text.
- Every IconButton has `aria-label` = tooltip text.
- Keyboard: every action reachable without a mouse (§PRODUCT keyboard map). Focus order: sidebar →
  header → center → right panel. Focus is trapped in dialogs, palette and Quick Capture.
- Kanban: cards are focusable; Space picks up, arrows move across columns and positions, Space drops, Esc
  cancels (dnd-kit keyboard sensor), with live region announcements ("Moved to In progress, position 2
  of 5").
- Roles: sidebar `nav` with `aria-current="page"`; FolderTabs/TabCard use the tabs pattern; accordions
  use `button[aria-expanded]` + region; toasts use `role="status"`.
- Motion: honor `prefers-reduced-motion` (§3.8).
- Text scaling: layouts survive 125% zoom (⌘+) without overlap; the sidebar switches to rail at small
  effective widths per §7.1.
- Language: set `lang` on note content from `ai_language` when known (affects screen readers and
  hyphenation).

---

## 13. Content and voice

- English UI, sentence case everywhere ("New note", not "New Note"). No exclamation marks.
- Short verbs on buttons: "Save", "Add task", "Apply", "Undo", "Retry".
- Counts use digits. Dates: "Today", "Yesterday", "Mon, Dec 22", then "Dec 22, 2025" when not this
  year. Times 24h `10:42` in DM Mono.
- Name things the user named in their language; never translate user content.

| Context | Copy |
|---|---|
| Quick capture placeholder | "Write or dictate a thought…" |
| Quick capture footer | "AI will title and file this" |
| Task mode placeholder | "Add a task — use @name to assign, fri for a date, !high for priority" |
| Destination (mine) | "Goes to My tasks" |
| Destination (team) | "Goes to Team board · {Name}" |
| AI command placeholder | "Ask AI to edit, organize, or act on this note…" |
| Ask AI placeholder | "Ask about your notes…" |
| Empty all notes | Title "Nothing captured yet" · Body "Press ⌃⌥N anywhere on your Mac to write or dictate a note. Basquiat files it for you." · Button "New note" |
| Empty team | Title "Add your team" · Body "Mention someone with @ in a task and it lands on their column here." · Button "Add person" |
| No API key banner | "Add an Anthropic API key to turn on AI organizing and Ask AI." · Button "Open settings" |
| Offline banner | "You're offline. Notes save locally; AI will catch up when you're back." |
| AI failed chip tooltip | "Couldn't organize this note: {reason}. Retry or file it yourself." |
| Delete note confirm | none; delete is undoable via toast "Note moved to trash · Undo" |

---

## 14. Do and don't

| Do | Don't |
|---|---|
| Use one ObsidianButton per region | Put two dark buttons next to each other |
| Use identity colors as dots, rings, tints | Color text, icons or backgrounds with identity colors |
| Nest cards with one fill step and padding ≥ 8 | Nest more than three levels deep |
| Use hairlines `#E9E9E9` / `#EEEEEE` | Use borders darker than `gray-300` |
| Use pill shapes for controls | Mix square buttons into the UI |
| Keep shadows near-invisible (e1/e2) | Use colored or large blurry shadows on resting cards |
| Show AI provenance with `Sparkles` | Use rainbow gradients for AI except the 2px activity bar |
| Use mono labels for section headers | Use uppercase or letter-spaced sans labels |
| Keep motion short and eased | Bounce, overshoot more than 2%, or animate layout on every keystroke |

---

## 15. QA visual checklist (run on every screen before calling it done)

1. Screenshot side by side with ref #2 at the same zoom: sidebar width ratio, header height, pill
   radii, hairline colors look identical in character.
2. No raw hex in component code (`rg '#[0-9a-fA-F]{3,8}' src --glob '!**/tokens.css'` finds only the
   graph painter fallbacks).
3. All text uses scale tokens (`text-display … text-mono-num`).
4. Every interactive element shows hover, pressed and focus-visible states.
5. Turkish sample `Bugün Ayşe ile görüştük: İş planı, ğüşıöç` renders in all weights without fallback.
6. Reduced motion toggled on in macOS settings: no slides, no shimmer motion, no rotating chevron jump.
7. Window at 1000×640 and 1728×1080: no overlap, correct collapse behavior (§7.1).
8. Quick Capture over a bright wallpaper and over a dark wallpaper: text stays readable (glass tint ≥ 0.8).
9. Graph with 2,000 synthetic nodes: ≥ 50 fps while panning.

---

## 16. Decision rules (when this document is silent)

1. Find the closest component in the references and copy its anatomy.
2. Prefer fewer fills and fewer borders.
3. Prefer `fg-2` over `fg` for secondary text, `subtle` over `hover` for persistent fills.
4. Use the smallest radius step that keeps the element pill-like or card-like as its peers.
5. If a new token seems necessary, it is not. Reuse one. If you are certain, add it to §3 and §4 in the
   same change and note why.
