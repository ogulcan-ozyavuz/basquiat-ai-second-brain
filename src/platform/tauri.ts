import { emit, listen } from '@tauri-apps/api/event';
import { dirname, basename } from '@tauri-apps/api/path';
import { save, open } from '@tauri-apps/plugin-dialog';
import { enable, disable, isEnabled } from '@tauri-apps/plugin-autostart';
import { openUrl, revealItemInDir } from '@tauri-apps/plugin-opener';
import { createTauriDb } from '../data/drivers/tauri';
import { invokeNative } from './invoke';
import type { AppEvents, Platform, WindowLabel } from './types';

export async function createTauriPlatform(windowLabel: WindowLabel): Promise<Platform> {
  return {
    kind: 'tauri',
    windowLabel,
    db: createTauriDb(),
    events: {
      emit,
      listen: <K extends keyof AppEvents>(name: K, handler: (payload: AppEvents[K]) => void) =>
        listen<AppEvents[K]>(name, (event) => handler(event.payload)),
    },
    keychain: {
      getApiKey: () => invokeNative('get_api_key'),
      setApiKey: (key) => invokeNative('set_api_key', { key }),
      deleteApiKey: () => invokeNative('delete_api_key'),
    },
    capture: {
      show: (mode) => invokeNative('show_capture', { mode }),
      hide: ({ restoreFocus }) => invokeNative('hide_capture', { restoreFocus }),
    },
    main: { show: (route) => invokeNative('show_main', { route }) },
    shortcuts: { update: ({ quickNote, quickTask }) => invokeNative('update_shortcuts', { quickNote, quickTask }) },
    autostart: { isEnabled, setEnabled: (enabled) => (enabled ? enable() : disable()) },
    tray: { setVisible: (visible) => invokeNative('set_tray_visible', { visible }) },
    files: {
      async saveText({ defaultName, content }) {
        const path = await save({ defaultPath: defaultName, filters: [{ name: 'Markdown', extensions: ['md'] }] });
        if (path === null) return null;
        await invokeNative('write_files', {
          dir: await dirname(path),
          files: [{ relPath: await basename(path), content }],
        });
        return path;
      },
      async pickDirectory() {
        const selected = await open({ directory: true, multiple: false });
        return typeof selected === 'string' ? selected : null;
      },
      writeFiles: (dir, files) => invokeNative('write_files', { dir, files }),
      revealInFinder: revealItemInDir,
    },
    backup: { now: () => invokeNative('backup_now'), last: () => invokeNative('backup_last') },
    dbPath: () => invokeNative('db_path'),
    signalReady: () => invokeNative('app_ready'),
    quit: () => invokeNative('quit_app'),
    quitReady: () => invokeNative('quit_ready'),
    openExternal: (url) => openUrl(url),
  };
}
