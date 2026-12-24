// Platform contract (PRODUCT.md §11.3, §11.6). Features never import @tauri-apps/* directly — only this interface.
// Two implementations: Tauri (real app) and web (dev:web mode, Playwright) with BroadcastChannel events.
import type { Db } from '../data/db';
import type { DbChange } from '../data/types';

export type CaptureMode = 'note' | 'task';
export type WindowLabel = 'main' | 'capture';

export interface AppEvents {
  'db://changed': DbChange;
  /** `at`: wall-clock ms when Rust handled the shortcut (AC1.1 latency log); absent in web mode. */
  'capture://open': { mode: CaptureMode; at?: number };
  'main://navigate': { route: string };
  'app://ready': Record<string, never>;
  'settings://changed': { keys: string[] };
  /** Rust → every window: save what is pending, then call `platform.quitReady()` (PRODUCT §14 flush on quit). */
  'app://quit-requested': Record<string, never>;
}

/** Tauri accelerator strings, e.g. 'Control+Alt+N'. Defaults: quickNote 'Control+Alt+N', quickTask 'Control+Alt+T'. */
export interface ShortcutConfig {
  quickNote: string;
  quickTask: string;
}
export type ShortcutResult = { ok: true } | { ok: false; which: keyof ShortcutConfig; error: string };

/** Wispr Flow's local history (PRODUCT F16). `error` starting with `schema:` means Wispr changed its format. */
export interface WisprStatus {
  state: 'not_found' | 'ok' | 'error';
  path: string;
  error: string | null;
  appVersion: string | null;
  lastDictationAt: number | null;
}
/** One Wispr history row, as stored by Wispr. Which rows become notes is decided in `features/wispr`. */
export interface WisprEntry {
  id: string;
  /** Wispr's own status: 'formatted' is final; 'raw_transcript' may never be formatted. */
  status: string;
  formattedText: string | null;
  asrText: string | null;
  /** macOS bundle id of the app dictated into; null when Wispr didn't record one. */
  app: string | null;
  appName: string | null;
  dictatedAt: number;
  numWords: number | null;
  isArchived: boolean;
}

export interface Platform {
  readonly kind: 'tauri' | 'web';
  readonly windowLabel: WindowLabel;
  readonly db: Db;
  events: {
    /** Broadcasts to every window, including the sender. */
    emit<K extends keyof AppEvents>(name: K, payload: AppEvents[K]): Promise<void>;
    listen<K extends keyof AppEvents>(name: K, handler: (payload: AppEvents[K]) => void): Promise<() => void>;
  };
  keychain: {
    getApiKey(): Promise<string | null>;
    setApiKey(key: string): Promise<void>;
    deleteApiKey(): Promise<void>;
  };
  capture: {
    show(mode: CaptureMode): Promise<void>;
    /** restoreFocus: hide the app when the main window was not frontmost before the shortcut (F1 §6). */
    hide(opts: { restoreFocus: boolean }): Promise<void>;
  };
  main: {
    show(route?: string): Promise<void>;
  };
  shortcuts: {
    update(config: ShortcutConfig): Promise<ShortcutResult>;
  };
  autostart: {
    isEnabled(): Promise<boolean>;
    setEnabled(enabled: boolean): Promise<void>;
  };
  tray: {
    setVisible(visible: boolean): Promise<void>;
  };
  files: {
    /** Save dialog; returns the chosen path or null when cancelled. */
    saveText(opts: { defaultName: string; content: string }): Promise<string | null>;
    pickDirectory(): Promise<string | null>;
    writeFiles(dir: string, files: Array<{ relPath: string; content: string }>): Promise<void>;
    revealInFinder(path: string): Promise<void>;
  };
  backup: {
    /** VACUUM INTO backups/basquiat-YYYYMMDD-HHmm.db next to the DB, keeps the latest 7 (F17). Returns the path. */
    now(): Promise<string>;
    last(): Promise<{ path: string; at: number } | null>;
  };
  dbPath(): Promise<string>;
  wispr: {
    status(): Promise<WisprStatus>;
    /** Every row dictated at or after `sinceMs`, oldest first. An absent Wispr install yields []. */
    read(opts: { sinceMs: number }): Promise<WisprEntry[]>;
  };
  /** Images in notes (PRODUCT F4 §9). Names are bare `<ULID>.<ext>`; Markdown refers to `attachments/<name>`. */
  attachments: {
    /** Stores image bytes; the extension comes from the bytes. Rejects non-images and files over 25 MB. */
    save(bytes: Uint8Array): Promise<string>;
    /** Open dialog for images; stores copies and returns their names in order ([] when cancelled). */
    pick(): Promise<string[]>;
    /** A URL the webview can show for a stored name ('' when unknown). */
    displayUrl(name: string): string;
    list(): Promise<Array<{ name: string; modifiedAt: number }>>;
    remove(names: string[]): Promise<void>;
    /** Copies stored files into `<dir>/attachments/`, skipping missing ones; returns the names copied. */
    copyTo(dir: string, names: string[]): Promise<string[]>;
  };
  /** Main window calls this after migrations; the Rust side then creates the hidden capture window. */
  signalReady(): Promise<void>;
  /** Asks to quit (user menu, ⌘Q, tray all take this path): windows flush first, then the app exits. Web: no-op. */
  quit(): Promise<void>;
  /** This window has saved everything after `app://quit-requested`. */
  quitReady(): Promise<void>;
  /** Opens an http(s)/mailto link in the default browser; never inside the app's webview. */
  openExternal(url: string): Promise<void>;
}
