# Basquiat v1 — manual acceptance (real app)

These checks need a real Mac session (global shortcuts, other apps, full-screen Spaces, Keychain, login
items). Automated coverage is listed at the end. Record each result as **Pass / Fail + note** in the
table at the bottom.

## 0. Setup

1. Build: `pnpm tauri build --debug --bundles app` (or use the existing
   `src-tauri/target/debug/bundle/macos/Basquiat.app`). Debug builds keep Web Inspector enabled.
2. Open: `open src-tauri/target/debug/bundle/macos/Basquiat.app`.
3. Finish onboarding: Welcome → Shortcuts (press ⌃⌥N and ⌃⌥T in the live test) → AI key (paste your
   Anthropic key, or skip for the offline checks) → Team (add Ayşe Kaya `@ayse`).
4. To read the capture timing log: open the panel with ⌃⌥N, right-click inside it → **Inspect Element** →
   **Console**. Keep the inspector docked in its own window.

## 1. Quick Capture

| ID | Steps | Pass when |
|---|---|---|
| AC1.1 | Hide Basquiat (⌘H). Focus TextEdit. Press ⌃⌥N and type immediately. Repeat 20 times (Esc between). | The first character appears in the panel every time. Console lines `[capture] shortcut → ready N ms` have p95 ≤ 150 ms (sort the 20 values, take the 19th). |
| AC1.2 | Type `Pricing follow-up with @ayse` → ⌘↵. | Exactly one new note; it is at the top of All notes in the main window within 300 ms, without a refresh. |
| AC1.3 | ⌃⌥N, type `draft one`, Esc, ⌃⌥N again. | `draft one` is still there, cursor at the end. |
| AC1.4 | Focus TextEdit and click in a document. ⌃⌥N → type → ⌘↵. Then type `xyz` right away. | TextEdit is frontmost again and receives `xyz`. |
| AC1.5 | ⌃⌥N, then dictate with Wispr Flow (its hotkey) "Remember to send the deck on Friday". | The dictated text lands in the panel editor. ⌘↵ saves it. |
| AC1.6 | Turn Wi-Fi off. ⌃⌥N → type → ⌘↵. | The note saves. With a key: it shows "Organizing…" and organizes once Wi-Fi is back. Without a key: no AI chip. |
| AC1.7 | ⌃⌥N, then ⌃⌥N again. | The second press hides the panel (draft kept). |
| Full screen | Put Safari in full screen (⌃⌘F). Press ⌃⌥N, then ⌃⌥T. | The panel appears over the full-screen Space in both modes and takes typing. **If it opens on another Space or behind Safari, mark Fail**: the planned fix is an `NSPanel` (`tauri-nspanel`, PRODUCT §11.5). |
| Quick task | ⌃⌥T → `Send deck @ayse fri !high` → ↵. | Footer said "Goes to Team board · Ayşe Kaya"; the task is on Team (Ayşe's column), not on My tasks; due Friday, High. |

## 2. Background AI (needs a key, online)

| ID | Steps | Pass when |
|---|---|---|
| AC5.1 | Capture 5 notes of 2–4 sentences with the main window open. | Each gets a title, category and summary within 10 s (median). |
| Hidden window (App Nap) | Close the main window (⌘W) and wait 2 minutes. Capture a note with ⌃⌥N. Wait 15 s, then click the menu bar icon → Open Basquiat. | The note is already titled and filed when the window appears. **If it only starts organizing after the window opens, mark Fail**: the planned fix is `NSProcessInfo.beginActivity` while jobs are queued (PRODUCT §11.5). |
| Ask AI | Open a note → right panel → Ask AI → "What did we decide about pricing?". | Streams an answer with numbered sources; clicking a source opens the note. |

## 3. App lifecycle and data

| ID | Steps | Pass when |
|---|---|---|
| Keychain | Settings (⌘,) → AI → paste the key → **Test** → **Save key**. Quit (user menu → Quit) and reopen. | Settings › AI shows the key as saved and **Test** succeeds. Keychain Access lists service `com.ogulcan.basquiat`, account `anthropic`. |
| Launch at login | After onboarding, open System Settings → General → Login Items. Then Settings › General → turn **Launch at login** off. | Basquiat is listed after onboarding and disappears after turning it off. Log out and in once with it on: Basquiat starts hidden in the menu bar. |
| Backups | Look in `~/Library/Application Support/com.ogulcan.basquiat/backups/`. Then Settings › Data → **Back up now**. | A `basquiat-YYYYMMDD-HHmm.db` file exists from launch; Back up now adds one and "Last backup" updates. At most 7 files are kept. |
| Single instance | With the app running, open the `.app` again. | The existing window comes forward; no second menu bar icon. |
| Close hides | Close the main window, then press ⌃⌥N. | Capture still works; the menu bar icon reopens the window. |
| Quit keeps typing | Open a note, type a sentence and press ⌘Q within half a second. Reopen. Repeat with the tray's "Quit Basquiat" and with text left in the ⌃⌥N panel. | The sentence (and the capture draft) is there every time. Quitting takes under 2 s. |
| Links | In Ask AI, ask something whose answer contains a URL (or put `https://example.com` in a task update) and click it. | The page opens in your default browser; the Basquiat window stays on the app. |

## 4. Already verified by the lead (2026-12-24)

- Debug build compiles and bundles (`Basquiat.app`, 41 MB); the app starts with no stderr errors.
- On launch, migrations ran (`PRAGMA user_version = 2`, the three brief-staleness triggers exist) and the
  launch backup was written (`backups/basquiat-20261224-0358.db`).
- Automated: 463 unit/integration tests; Playwright smoke (`pnpm e2e`, web mode): capture → All notes,
  quick task `@ayse` → Team only, drag card between columns → stored, graphs paint nodes — green 3 runs in a row.
- AI requests follow API version `2026-10-21` (no `temperature`, no forced `tool_choice`, first turn is the
  user's); every agent test asserts it through the fake client. No live API call was made (no key on the
  build machine).

Not verifiable from the build machine: the terminal has no Accessibility or Screen Recording permission,
so global shortcuts, window visibility, focus return and full-screen behavior need the steps above.

## Results

| Check | Result | Note |
|---|---|---|
| AC1.1 | | p95 = … ms |
| AC1.2 | | |
| AC1.3 | | |
| AC1.4 | | |
| AC1.5 | | |
| AC1.6 | | |
| AC1.7 | | |
| Full screen | | |
| Quick task | | |
| AC5.1 | | |
| Hidden window | | |
| Ask AI | | |
| Keychain | | |
| Launch at login | | |
| Backups | | |
| Single instance | | |
| Close hides | | |
| Quit keeps typing | | |
| Links | | |
