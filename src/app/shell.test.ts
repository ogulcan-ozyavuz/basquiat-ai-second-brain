import { describe, it, expect } from 'vitest';
import { makeRepos } from '../data/repos/testkit';
import { createQueryClient } from '../data/query';
import { initializeShell, applyStartupPreferences } from './bootstrap';
import { loadLayout, saveLayout } from './useLayoutState';
import { shortcutAction } from './shortcuts';
import { paletteCommands } from '../features/palette/commands';
import type { Platform } from '../platform/types';

describe('shell contracts', () => {
  it('restores platform preferences and only redirects an empty startup route', async () => {
    const fixture = await makeRepos();
    await fixture.repos.settings.set('ui.defaultView', '/team');
    await fixture.repos.settings.set('ui.showInMenuBar', false);
    await fixture.repos.settings.set('shortcuts.quickNote', 'Control+Alt+P');
    let visible = true;
    let accelerator = '';
    const platform = {
      tray: {
        setVisible: async (value: boolean) => {
          visible = value;
        },
      },
      shortcuts: {
        update: async (value: { quickNote: string }) => {
          accelerator = value.quickNote;
          return { ok: true };
        },
      },
    } as unknown as Platform;
    expect(await applyStartupPreferences(platform, fixture.repos, '')).toBe('/team');
    expect(await applyStartupPreferences(platform, fixture.repos, '/note/existing')).toBe(null);
    expect(visible).toBe(false);
    expect(accelerator).toBe('Control+Alt+P');
    fixture.close();
  });
  it('bootstrap_runs_migrations_only_in_main and invalidates once through the platform echo', async () => {
    const fixture = await makeRepos();
    const events: string[] = [];
    let migrations = 0;
    const listeners = new Set<(payload: unknown) => void>();
    const platform = {
      kind: 'web',
      windowLabel: 'main',
      db: fixture.db,
      events: {
        // Mirrors the platform contract: emit reaches every listener, including the sender's own window.
        emit: async (name: string, payload: unknown) => {
          events.push(name);
          for (const listener of listeners) listener(payload);
        },
        listen: async (_name: string, handler: (payload: unknown) => void) => {
          listeners.add(handler);
          return () => listeners.delete(handler);
        },
      },
      signalReady: async () => {
        events.push('ready');
      },
    } as unknown as Platform;
    const client = createQueryClient();
    client.setQueryDefaults(['notes'], { meta: { tables: ['notes'] } });
    client.setQueryData(['notes'], []);
    const shell = await initializeShell(platform, client, async () => {
      migrations++;
    });
    await shell.repos.notes.create({ bodyMd: 'Local note', source: 'editor', enqueueClassify: false });
    expect(client.getQueryState(['notes'])?.isInvalidated).toBe(true);
    expect(events).toContain('db://changed');
    expect(migrations).toBe(1);
    shell.dispose();
    const capture = await initializeShell({ ...platform, windowLabel: 'capture' }, client, async () => {
      migrations++;
    });
    expect(migrations).toBe(1);
    capture.dispose();
    fixture.close();
  });
  it('purges_trash_older_than_30_days_on_start', async () => {
    const fixture = await makeRepos({ now: () => 1 });
    const note = await fixture.repos.notes.create({ bodyMd: 'Old', source: 'editor', enqueueClassify: false });
    await fixture.repos.notes.trash(note.id);
    const platform = {
      kind: 'web',
      windowLabel: 'main',
      db: fixture.db,
      events: { emit: async () => {}, listen: async () => () => {} },
    } as unknown as Platform;
    const shell = await initializeShell(platform, createQueryClient(), async () => {});
    expect(await shell.repos.notes.listTrash()).toEqual([]);
    shell.dispose();
    fixture.close();
  });
  it('layout_state_persists', async () => {
    const fixture = await makeRepos();
    await saveLayout(fixture.repos.settings, {
      sidebar: true,
      open: false,
      width: 510,
      tab: 'links',
      sections: { Projects: false },
    });
    expect(await loadLayout(fixture.repos.settings)).toEqual({
      sidebar: true,
      open: false,
      width: 510,
      tab: 'links',
      sections: { Projects: false },
    });
    fixture.close();
  });
  it('keyboard_map', () => {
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
    })) {
      expect(shortcutAction({ key, metaKey: true, ctrlKey: false, altKey: false, shiftKey: false }, false, true)).toBe(
        action,
      );
    }
    expect(shortcutAction({ key: '/', metaKey: false }, false, true)).toBe('palette');
    expect(shortcutAction({ key: '/', metaKey: false }, true, true)).toBe(null);
  });
  it('mac_ignores_ctrl_so_text_editing_keys_work', () => {
    expect(shortcutAction({ key: 'n', ctrlKey: true }, true, true)).toBe(null);
    expect(shortcutAction({ key: 'k', ctrlKey: true }, false, true)).toBe(null);
    expect(shortcutAction({ key: 'n', ctrlKey: true }, false, false)).toBe('new-note');
  });
  it('turkish_q_layout_falls_back_to_physical_keys', () => {
    // ⌘⌥ on Turkish-Q produces other characters for these keys; the physical key code still matches.
    expect(shortcutAction({ key: '«', code: 'Backslash', metaKey: true, altKey: true }, false, true)).toBe('sidebar');
    expect(shortcutAction({ key: '“', code: 'BracketLeft', metaKey: true, altKey: true }, false, true)).toBe('back');
    expect(shortcutAction({ key: '\\', code: 'Minus', metaKey: true, altKey: true }, false, true)).toBe('sidebar');
  });
  it('palette_groups_and_commands', () => {
    expect(paletteCommands('').map((c) => c.label)).toContain('Toggle right panel');
    expect(paletteCommands('new').map((c) => c.label)).toEqual(['New note', 'New task']);
  });
});
