import { describe, expect, it } from 'vitest';
import {
  actionFor,
  DEFAULT_KEYMAP,
  resolveKeymap,
  shortcutLabel,
  validateAppShortcut,
  validateGlobalShortcut,
  type KeyLike,
} from './keymap';

const cmd = (key: string, extra: Partial<KeyLike> = {}): KeyLike => ({ key, metaKey: true, ...extra });

describe('keymap', () => {
  it('default map covers every in-app action, plus bare / for search when not typing', () => {
    for (const [key, action] of Object.entries({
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
      j: 'ai-command',
      f: 'find',
    }))
      expect(actionFor(cmd(key), DEFAULT_KEYMAP, false, true)).toBe(action);
    expect(actionFor(cmd('J', { shiftKey: true, code: 'KeyJ' }), DEFAULT_KEYMAP, false, true)).toBe('ask');
    expect(actionFor({ key: '/' }, DEFAULT_KEYMAP, false, true)).toBe('palette');
    expect(actionFor({ key: '/' }, DEFAULT_KEYMAP, true, true)).toBe(null);
  });

  it('on macOS Ctrl is left to text editing; off-Mac Ctrl plays ⌘', () => {
    expect(actionFor({ key: 'n', ctrlKey: true }, DEFAULT_KEYMAP, true, true)).toBe(null);
    expect(actionFor({ key: 'k', ctrlKey: true }, DEFAULT_KEYMAP, false, true)).toBe(null);
    expect(actionFor({ key: 'n', ctrlKey: true }, DEFAULT_KEYMAP, false, false)).toBe('new-note');
  });

  it('turkish_q_layout_falls_back_to_physical_keys', () => {
    // ⌘⌥ on Turkish-Q produces other characters for these keys; the physical key code still matches.
    const mac = true;
    expect(actionFor(cmd('«', { code: 'Backslash', altKey: true }), DEFAULT_KEYMAP, false, mac)).toBe('sidebar');
    expect(actionFor(cmd('“', { code: 'BracketLeft', altKey: true }), DEFAULT_KEYMAP, false, mac)).toBe('back');
    expect(actionFor(cmd('\\', { code: 'Minus', altKey: true }), DEFAULT_KEYMAP, false, mac)).toBe('sidebar');
  });

  it('a custom shortcut replaces the default, which then does nothing', () => {
    const keymap = resolveKeymap({ palette: 'Super+Shift+P', sidebar: 'Super+Alt+S' });
    expect(actionFor(cmd('P', { shiftKey: true, code: 'KeyP' }), keymap, false, true)).toBe('palette');
    expect(actionFor(cmd('k'), keymap, false, true)).toBe(null);
    // Letters bind by physical key, so ⌥ typing "ß" still reaches ⌘⌥S.
    expect(actionFor(cmd('ß', { altKey: true, code: 'KeyS' }), keymap, false, true)).toBe('sidebar');
    expect(actionFor(cmd('\\'), keymap, false, true)).toBe(null);
  });

  it('saved shortcuts that are unknown, malformed or without ⌘ fall back to defaults', () => {
    const keymap = resolveKeymap({ palette: 'Shift', 'new-note': 'Control+N', ghost: 'Super+G', find: 42 });
    expect(keymap).toEqual(DEFAULT_KEYMAP);
    expect(resolveKeymap('garbage')).toEqual(DEFAULT_KEYMAP);
  });

  it('explains why a shortcut cannot be used', () => {
    const globals = ['Control+Alt+N', 'Super+Alt+T'];
    expect(validateAppShortcut('Control+Alt+P', 'palette', DEFAULT_KEYMAP, globals)).toBe(
      'Use ⌘ with a key, so typing in notes is never affected.',
    );
    expect(validateAppShortcut('Super+C', 'palette', DEFAULT_KEYMAP, globals)).toBe('⌘C is reserved for Copy.');
    expect(validateAppShortcut('Super+N', 'palette', DEFAULT_KEYMAP, globals)).toBe('⌘N is already used for New note.');
    expect(validateAppShortcut('Alt+Super+T', 'palette', DEFAULT_KEYMAP, globals)).toBe(
      '⌥⌘T is a capture shortcut that works anywhere on your Mac.',
    );
    expect(validateAppShortcut('Super+K', 'palette', DEFAULT_KEYMAP, globals)).toBe(null);
    expect(validateAppShortcut('Super+Shift+P', 'palette', DEFAULT_KEYMAP, globals)).toBe(null);
    const other = { label: 'Quick task', value: 'Control+Alt+T' };
    expect(validateGlobalShortcut('Control+Alt+T', other, DEFAULT_KEYMAP)).toBe('⌃⌥T is already used for Quick task.');
    expect(validateGlobalShortcut('Super+K', other, DEFAULT_KEYMAP)).toBe(
      '⌘K is used in Basquiat for Search and commands.',
    );
    expect(validateGlobalShortcut('Control+Alt+M', other, DEFAULT_KEYMAP)).toBe(null);
  });

  it('labels read like macOS menus', () => {
    expect(shortcutLabel('Super+Shift+J')).toBe('⌘⇧J');
    expect(shortcutLabel('Control+Alt+N')).toBe('⌃⌥N');
    expect(shortcutLabel('Super+Enter')).toBe('⌘↵');
  });
});
