import { convertFileSrc } from '@tauri-apps/api/core';
import { emit, listen } from '@tauri-apps/api/event';
import { dirname, basename } from '@tauri-apps/api/path';
import { save, open } from '@tauri-apps/plugin-dialog';
import { enable, disable, isEnabled } from '@tauri-apps/plugin-autostart';
import { openUrl, revealItemInDir } from '@tauri-apps/plugin-opener';
import { createTauriDb } from '../data/drivers/tauri';
import { isAttachmentName } from '../lib/attachments';
import { newId } from '../lib/ids';
import { invokeNative } from './invoke';
import type { AppEvents, Platform, WindowLabel } from './types';

export async function createTauriPlatform(windowLabel: WindowLabel): Promise<Platform> {
  // The editor renders images synchronously, so the folder is resolved once up front.
  const attachmentsDir = await invokeNative<string>('attachments_dir');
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
    wispr: {
      status: () => invokeNative('wispr_status'),
      read: ({ sinceMs }) => invokeNative('wispr_read', { sinceMs }),
    },
    attachments: {
      save: (bytes) => invokeNative<string>('attachment_write', bytes, { headers: { 'x-attachment-id': newId() } }),
      async pick() {
        const selected = await open({
          multiple: true,
          filters: [{ name: 'Images', extensions: ['png', 'jpg', 'jpeg', 'gif', 'webp'] }],
        });
        const paths = selected === null ? [] : Array.isArray(selected) ? selected : [selected];
        const names: string[] = [];
        for (const path of paths) names.push(await invokeNative<string>('attachment_import', { id: newId(), path }));
        return names;
      },
      displayUrl: (name) => (isAttachmentName(name) ? convertFileSrc(`${attachmentsDir}/${name}`) : ''),
      list: () => invokeNative('attachments_list'),
      remove: (names) => invokeNative('attachments_remove', { names }),
      copyTo: (dir, names) => invokeNative('attachments_copy', { dir, names }),
    },
    signalReady: () => invokeNative('app_ready'),
    quit: () => invokeNative('quit_app'),
    quitReady: () => invokeNative('quit_ready'),
    openExternal: (url) => openUrl(url),
  };
}
