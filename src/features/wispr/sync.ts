// Wispr Flow → notes (PRODUCT F16). Runs in the main window: polls Wispr's local history while the setting is
// on and turns every finished dictation into a note. All import rules live here so they are testable.
import type { JSONContent } from '@tiptap/core';
import type { Repos } from '../../data/repos/types';
import type { Platform, WisprEntry } from '../../platform/types';
import { editorJsonToMarkdown } from '../editor/markdown';

export const WISPR_KEYS = {
  enabled: 'wispr.enabled',
  /** Ms; reset to "now" each time the integration is turned on. Older dictations need the explicit import. */
  since: 'wispr.since',
  /** Bundle ids never imported; `''` stands for dictations without an app. */
  excludedApps: 'wispr.excludedApps',
} as const;
export const POLL_MS = 5_000;
/** A raw transcript may still be formatted; after this long Wispr has given up and pasted the raw text. */
export const RAW_GRACE_MS = 10 * 60_000;
/** Re-read this far behind the newest import: Wispr finishes rows in place, sometimes minutes later. */
export const OVERLAP_MS = 2 * 3_600_000;
/** Dictations into Basquiat itself already became notes through Quick Capture or the editor. */
const SELF_APPS = new Set(['com.ogulcan.basquiat', 'com.ogulcan.notetaker']);

export const appKey = (entry: Pick<WisprEntry, 'app'>): string => entry.app ?? '';

/** The text a dictation becomes, or null when it is unfinished, dismissed, empty, archived or Basquiat's own. */
export function dictationText(entry: WisprEntry, now: number): string | null {
  if (entry.isArchived || (entry.app !== null && SELF_APPS.has(entry.app))) return null;
  const formatted = entry.formattedText?.trim();
  if (entry.status === 'formatted' && formatted) return formatted;
  const raw = entry.asrText?.trim();
  if (entry.status === 'raw_transcript' && raw && now - entry.dictatedAt >= RAW_GRACE_MS) return raw;
  return null;
}

/** Line starts that Markdown would read as a heading, list, rule or setext underline. */
const BLOCK_STARTS: Array<[RegExp, string]> = [
  [/^(\s*)(#)(?=#{0,5}(?:\s|$))/, '$1\\$2'],
  [/^(\s*)([-+])(?=\s|$)/, '$1\\$2'],
  [/^(\s*)(\d{1,9})([.)])(?=\s|$)/, '$1$2\\$3'],
  [/^(\s*)([-=_])(?=\2+\s*$)/, '$1\\$2'],
];
/** `#tag` and `@handle` would become topics and mentions; `\#`/`\@` are the editor's literal forms. */
const INLINE_TRIGGER = /(^|[^\p{L}\p{N}_\\&])([#@])(?=[\p{L}\p{N}_.-])/gu;

/** Literal text → Markdown that reads back as the same paragraphs of plain text (no headings, lists, tags). */
export function textToMarkdown(text: string): string {
  const paragraphs = text
    .replace(/\r\n?/g, '\n')
    .split(/\n[ \t]*\n/)
    .map((paragraph) => paragraph.trim())
    .filter(Boolean);
  const doc: JSONContent = {
    type: 'doc',
    content: paragraphs.map((paragraph) => ({
      type: 'paragraph',
      content: paragraph
        .split('\n')
        .flatMap((line, index) => [
          ...(index ? [{ type: 'hardBreak' }] : []),
          ...(line ? [{ type: 'text', text: line }] : []),
        ]),
    })),
  };
  // The serializer escapes inline syntax (`*`, `_`, `[`, `<`…) but not block markers at a line start, and it keeps
  // `#`/`@` as typed. Every output line is paragraph text here, so escaping per line is safe.
  return editorJsonToMarkdown(doc)
    .split('\n')
    .map((line) =>
      BLOCK_STARTS.reduce((out, [pattern, replacement]) => out.replace(pattern, replacement), line).replace(
        INLINE_TRIGGER,
        '$1\\$2',
      ),
    )
    .join('\n');
}

export interface WisprSettings {
  enabled: boolean;
  since: number | null;
  excludedApps: string[];
}
export async function readWisprSettings(repos: Repos): Promise<WisprSettings> {
  const [enabled, since, excludedApps] = await Promise.all([
    repos.settings.get(WISPR_KEYS.enabled, false),
    repos.settings.get<number | null>(WISPR_KEYS.since, null),
    repos.settings.get<string[]>(WISPR_KEYS.excludedApps, []),
  ]);
  return { enabled, since, excludedApps };
}

export interface Importable {
  entry: WisprEntry;
  text: string;
}
/**
 * Entries that would become notes: finished, from an included app, never imported. `range` 'auto' keeps those
 * dictated since the integration was turned on; 'earlier' keeps the ones before (the explicit import).
 */
export async function importable(
  repos: Repos,
  entries: WisprEntry[],
  settings: WisprSettings,
  range: 'auto' | 'earlier',
  now: number,
): Promise<Importable[]> {
  const since = settings.since ?? now;
  const excluded = new Set(settings.excludedApps);
  const candidates: Importable[] = [];
  for (const entry of entries) {
    if ((range === 'auto') !== entry.dictatedAt >= since || excluded.has(appKey(entry))) continue;
    const text = dictationText(entry, now);
    if (text !== null) candidates.push({ entry, text });
  }
  const imported = await repos.dictations.importedIds(candidates.map(({ entry }) => entry.id));
  return candidates
    .filter(({ entry }) => !imported.has(entry.id))
    .sort((a, b) => a.entry.dictatedAt - b.entry.dictatedAt);
}

export async function importDictations(
  repos: Repos,
  items: Importable[],
  onProgress?: (done: number, total: number) => void,
): Promise<number> {
  let done = 0;
  for (const { entry, text } of items) {
    await repos.dictations.import({
      entryId: entry.id,
      bodyMd: textToMarkdown(text),
      app: entry.app,
      appName: entry.appName,
      dictatedAt: entry.dictatedAt,
    });
    done += 1;
    onProgress?.(done, items.length);
  }
  return done;
}

interface SyncDeps {
  platform: Pick<Platform, 'wispr'>;
  repos: Repos;
  now?: () => number;
}

/** One poll: imports what Wispr finished since the last import. Returns how many notes were created. */
export async function syncOnce({ platform, repos, now = Date.now }: SyncDeps): Promise<number> {
  const settings = await readWisprSettings(repos);
  if (!settings.enabled) return 0;
  const since = settings.since ?? now();
  const newest = await repos.dictations.newestDictatedAt();
  const entries = await platform.wispr.read({ sinceMs: Math.max(since, (newest ?? 0) - OVERLAP_MS) });
  return importDictations(repos, await importable(repos, entries, { ...settings, since }, 'auto', now()));
}

/** Finished dictations from before the integration was turned on, for Settings' explicit import. */
export async function earlierDictations({ platform, repos, now = Date.now }: SyncDeps): Promise<Importable[]> {
  const settings = await readWisprSettings(repos);
  return importable(repos, await platform.wispr.read({ sinceMs: 0 }), settings, 'earlier', now());
}

export interface WisprSync {
  /** Runs a poll now; concurrent calls share one run and queue at most one more. */
  tick(): Promise<void>;
  stop(): void;
}
export function startWisprSync({
  platform,
  repos,
  now = Date.now,
  interval = POLL_MS,
}: {
  platform: Pick<Platform, 'wispr' | 'events'>;
  repos: Repos;
  now?: () => number;
  interval?: number;
}): WisprSync {
  let stopped = false,
    again = false,
    running: Promise<void> | null = null;
  async function loop() {
    do {
      again = false;
      // Read failures show in Settings › Wispr Flow (status); a toast every 5 s would be noise.
      await syncOnce({ platform, repos, now }).catch((error) => console.warn('Wispr Flow sync failed', error));
    } while (again && !stopped);
  }
  function tick() {
    if (stopped) return Promise.resolve();
    if (running) {
      again = true;
      return running;
    }
    running = loop().finally(() => {
      running = null;
    });
    return running;
  }
  const timer = setInterval(() => void tick(), interval);
  let unlisten: (() => void) | null = null;
  void platform.events
    .listen('db://changed', (change) => {
      if (change.tables.includes('settings') && change.ids?.some((id) => id.startsWith('wispr.'))) void tick();
    })
    .then((stop) => {
      if (stopped) stop();
      else unlisten = stop;
    });
  void tick();
  return {
    tick,
    stop() {
      stopped = true;
      clearInterval(timer);
      unlisten?.();
    },
  };
}
