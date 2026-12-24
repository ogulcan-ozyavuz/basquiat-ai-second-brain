// Keyboard map (PRODUCT §13). In-app shortcuts have defaults the user can override in Settings › Shortcuts
// (stored as `shortcuts.app`, overrides only). Global capture shortcuts are registered by Rust and use the
// same accelerator format: modifiers in the order Control, Alt, Super, Shift, then the key ("Super+Shift+J").

export const APP_ACTIONS = [
  { id: 'new-note', label: 'New note', group: 'General', keys: 'Super+N' },
  { id: 'palette', label: 'Search and commands', group: 'General', keys: 'Super+K' },
  { id: 'settings', label: 'Settings', group: 'General', keys: 'Super+,' },
  { id: '/notes', label: 'All notes', group: 'Navigate', keys: 'Super+1' },
  { id: '/tasks', label: 'My tasks', group: 'Navigate', keys: 'Super+2' },
  { id: '/team', label: 'Team', group: 'Navigate', keys: 'Super+3' },
  { id: '/graph', label: 'Graph', group: 'Navigate', keys: 'Super+4' },
  { id: 'back', label: 'Back', group: 'Navigate', keys: 'Super+[' },
  { id: 'forward', label: 'Forward', group: 'Navigate', keys: 'Super+]' },
  { id: 'sidebar', label: 'Toggle sidebar', group: 'Navigate', keys: 'Super+\\' },
  { id: 'panel', label: 'Toggle right panel', group: 'Navigate', keys: 'Super+.' },
  { id: 'ai-command', label: 'AI command bar', group: 'Note', keys: 'Super+J' },
  { id: 'ask', label: 'Ask your notes', group: 'Note', keys: 'Super+Shift+J' },
  { id: 'find', label: 'Find in note', group: 'Note', keys: 'Super+F' },
] as const;
export type AppActionId = (typeof APP_ACTIONS)[number]['id'];
export type Keymap = Record<AppActionId, string>;
export const DEFAULT_KEYMAP = Object.fromEntries(APP_ACTIONS.map((a) => [a.id, a.keys])) as Keymap;
export const KEYMAP_SETTING = 'shortcuts.app';
export const DEFAULT_GLOBAL = { quickNote: 'Control+Alt+N', quickTask: 'Control+Alt+T' } as const;

interface Accelerator {
  control: boolean;
  alt: boolean;
  super: boolean;
  shift: boolean;
  key: string;
}
type Modifier = Exclude<keyof Accelerator, 'key'>;
const MODIFIERS: Record<string, Modifier> = {
  CONTROL: 'control',
  CTRL: 'control',
  ALT: 'alt',
  OPTION: 'alt',
  SUPER: 'super',
  COMMAND: 'super',
  CMD: 'super',
  META: 'super',
  CMDORCTRL: 'super',
  COMMANDORCONTROL: 'super',
  SHIFT: 'shift',
};

/** A pressed key as stored in accelerators: letters upper-case, space as "Space", named keys as-is. */
export function normalizeKey(key: string): string {
  return key === ' ' ? 'Space' : key.length === 1 ? key.toUpperCase() : key;
}

function parse(value: string): Accelerator | null {
  const plusKey = value.endsWith('++');
  const parts = (plusKey ? value.slice(0, -2) : value).split('+').filter(Boolean);
  const key = plusKey ? '+' : parts.pop();
  if (!key || MODIFIERS[key.toUpperCase()]) return null;
  const result: Accelerator = { control: false, alt: false, super: false, shift: false, key: normalizeKey(key) };
  for (const part of parts) {
    const modifier = MODIFIERS[part.toUpperCase()];
    if (!modifier) return null;
    result[modifier] = true;
  }
  return result;
}

function format(a: Accelerator): string {
  return [a.control && 'Control', a.alt && 'Alt', a.super && 'Super', a.shift && 'Shift', a.key]
    .filter(Boolean)
    .join('+');
}

/** One spelling per shortcut, so equal shortcuts compare equal. Null when it isn't a valid accelerator. */
export function canonicalShortcut(value: string): string | null {
  const parsed = parse(value);
  return parsed && format(parsed);
}

const GLYPHS: Record<string, string> = {
  Enter: '↵',
  Escape: '⎋',
  Backspace: '⌫',
  Delete: '⌦',
  Tab: '⇥',
  ArrowUp: '↑',
  ArrowDown: '↓',
  ArrowLeft: '←',
  ArrowRight: '→',
};

/** Glyphs for display, one per key: "Super+Shift+J" → ["⌘", "⇧", "J"]. */
export function shortcutKeys(value: string): string[] {
  const a = parse(value);
  if (!a) return [value];
  return [
    ...(a.control ? ['⌃'] : []),
    ...(a.alt ? ['⌥'] : []),
    ...(a.super ? ['⌘'] : []),
    ...(a.shift ? ['⇧'] : []),
    GLYPHS[a.key] ?? a.key,
  ];
}

/** Compact text for messages and labels: "⌘⇧J". */
export function shortcutLabel(value: string): string {
  return shortcutKeys(value).join('');
}

/** Saved overrides on top of the defaults; anything unknown or invalid falls back to the default. */
export function resolveKeymap(overrides: unknown): Keymap {
  const keymap = { ...DEFAULT_KEYMAP };
  if (!overrides || typeof overrides !== 'object') return keymap;
  for (const action of APP_ACTIONS) {
    const value = (overrides as Record<string, unknown>)[action.id];
    const parsed = typeof value === 'string' ? parse(value) : null;
    if (parsed?.super) keymap[action.id] = format(parsed);
  }
  return keymap;
}

export interface KeyLike {
  key: string;
  code?: string;
  metaKey?: boolean;
  ctrlKey?: boolean;
  altKey?: boolean;
  shiftKey?: boolean;
}
const CODE_KEYS: Record<string, string> = {
  Backslash: '\\',
  BracketLeft: '[',
  BracketRight: ']',
  Comma: ',',
  Period: '.',
  Slash: '/',
  Semicolon: ';',
  Quote: "'",
  Minus: '-',
  Equal: '=',
  Backquote: '`',
};
function codeKey(code = ''): string | null {
  if (/^Key[A-Z]$/.test(code)) return code.slice(3);
  if (/^Digit[0-9]$/.test(code)) return code.slice(5);
  return CODE_KEYS[code] ?? null;
}
const IS_MAC = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);

/**
 * Pass "key" matches the typed character, "code" the physical key (layouts where the character differs),
 * "loose" also tolerates a stray ⌥ on punctuation: on Turkish-Q, `\ [ ]` are typed with ⌥.
 */
function matches(event: KeyLike, value: string, mac: boolean, pass: 'key' | 'code' | 'loose'): boolean {
  const a = parse(value);
  if (!a) return false;
  let meta = !!event.metaKey;
  let ctrl = !!event.ctrlKey;
  // Off-Mac (browser dev mode) Ctrl plays ⌘'s role. On macOS Ctrl+N/K are text-editing keys in fields.
  if (!mac && ctrl && !meta && a.super && !a.control) [meta, ctrl] = [true, false];
  if (meta !== a.super || ctrl !== a.control || !!event.shiftKey !== a.shift) return false;
  const typed = normalizeKey(event.key);
  const physical = codeKey(event.code);
  if (pass !== 'loose') return !!event.altKey === a.alt && (pass === 'key' ? typed : physical) === a.key;
  const punctuation = a.key.length === 1 && !/^[A-Z0-9]$/.test(a.key);
  return !!event.altKey && !a.alt && punctuation && (typed === a.key || physical === a.key);
}

/** The in-app action for a key press, or null. `/` opens the palette when not typing (built in). */
export function actionFor(event: KeyLike, keymap: Keymap, typing: boolean, mac = IS_MAC): AppActionId | null {
  for (const pass of ['key', 'code', 'loose'] as const) {
    const hit = APP_ACTIONS.find((action) => matches(event, keymap[action.id], mac, pass));
    if (hit) return hit.id;
  }
  const bare = !event.metaKey && !event.ctrlKey && !event.altKey;
  return bare && event.key === '/' && !typing ? 'palette' : null;
}

// Shortcuts the system, the editor or Quick Capture already own; binding them would break those.
const RESERVED: Record<string, string> = {
  'Super+Q': 'Quit',
  'Super+W': 'Close window',
  'Super+H': 'Hide',
  'Super+M': 'Minimize',
  'Super+C': 'Copy',
  'Super+V': 'Paste',
  'Super+X': 'Cut',
  'Super+A': 'Select all',
  'Super+Z': 'Undo',
  'Super+Shift+Z': 'Redo',
  'Super+B': 'Bold',
  'Super+I': 'Italic',
  'Super+U': 'Underline',
  'Super+Enter': 'Save in Quick Capture',
};

/** Why `value` can't be used for in-app action `id`, or null when it can. */
export function validateAppShortcut(
  value: string,
  id: AppActionId,
  keymap: Keymap,
  globals: readonly string[],
): string | null {
  const shortcut = canonicalShortcut(value);
  if (!shortcut || !parse(shortcut)?.super) return 'Use ⌘ with a key, so typing in notes is never affected.';
  const label = shortcutLabel(shortcut);
  if (RESERVED[shortcut]) return `${label} is reserved for ${RESERVED[shortcut]}.`;
  const taken = APP_ACTIONS.find((action) => action.id !== id && keymap[action.id] === shortcut);
  if (taken) return `${label} is already used for ${taken.label}.`;
  if (globals.some((global) => canonicalShortcut(global) === shortcut))
    return `${label} is a capture shortcut that works anywhere on your Mac.`;
  return null;
}

/** Why `value` can't be a global capture shortcut, or null when it can (the OS may still refuse it). */
export function validateGlobalShortcut(value: string, other: { label: string; value: string }, keymap: Keymap) {
  const shortcut = canonicalShortcut(value);
  if (!shortcut) return 'Use Control, Option, or Command with a key.';
  const label = shortcutLabel(shortcut);
  if (canonicalShortcut(other.value) === shortcut) return `${label} is already used for ${other.label}.`;
  if (RESERVED[shortcut]) return `${label} is reserved for ${RESERVED[shortcut]}.`;
  const taken = APP_ACTIONS.find((action) => keymap[action.id] === shortcut);
  if (taken) return `${label} is used in Basquiat for ${taken.label}.`;
  return null;
}

export function isTyping(target: EventTarget | null) {
  return (
    target instanceof HTMLElement && !!target.closest('input,textarea,select,[contenteditable="true"],[role="textbox"]')
  );
}

/** True while a modal surface (palette, settings, dialogs) is open; app shortcuts must not act behind it. */
export function isModalOpen(doc: Document = document) {
  return doc.querySelector('[role="dialog"][aria-modal="true"], [role="alertdialog"]') !== null;
}
