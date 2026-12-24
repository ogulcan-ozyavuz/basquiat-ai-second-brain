// In-app keyboard map (PRODUCT §13). Global capture shortcuts live in Rust.

const BY_KEY: Record<string, string> = {
  '1': '/notes',
  '2': '/tasks',
  '3': '/team',
  '4': '/graph',
  '\\': 'sidebar',
  '.': 'panel',
  k: 'palette',
  n: 'new-note',
  '[': 'back',
  ']': 'forward',
  ',': 'settings',
};

// Physical-key fallback: on layouts such as Turkish-Q, `\`, `[` and `]` need ⌥, so `event.key` may not match.
const BY_CODE: Record<string, string> = {
  Digit1: '/notes',
  Digit2: '/tasks',
  Digit3: '/team',
  Digit4: '/graph',
  Backslash: 'sidebar',
  Period: 'panel',
  KeyK: 'palette',
  KeyN: 'new-note',
  BracketLeft: 'back',
  BracketRight: 'forward',
  Comma: 'settings',
};

const IS_MAC = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);

export function shortcutAction(
  event: { key: string; code?: string; metaKey?: boolean; ctrlKey?: boolean; altKey?: boolean; shiftKey?: boolean },
  typing: boolean,
  mac = IS_MAC,
): string | null {
  // ⌘ everywhere; Ctrl only off-Mac (web dev). On macOS Ctrl+N/K/[ are text-editing keys in fields.
  const command = (event.metaKey && !event.ctrlKey) || (!mac && !!event.ctrlKey && !event.metaKey);
  if (command && event.shiftKey) return event.key.toLowerCase() === 'j' || event.code === 'KeyJ' ? 'ask' : null;
  if (event.shiftKey) return null;
  if (command) return BY_KEY[event.key.toLowerCase()] ?? (event.code ? (BY_CODE[event.code] ?? null) : null);
  if (event.metaKey || event.ctrlKey || event.altKey) return null;
  return event.key === '/' && !typing ? 'palette' : null;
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
