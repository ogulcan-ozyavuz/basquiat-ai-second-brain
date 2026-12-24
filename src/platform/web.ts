import { createWebDb } from '../data/drivers/web';
import type { Db } from '../data/db';
import { createWebAttachments } from './webAttachments';
import { createWebWispr } from './webWispr';
import type { AppEvents, Platform, ShortcutConfig, WindowLabel } from './types';

/** A supplied database keeps browser integration tests independent of WASM initialization. */
export async function createWebPlatform(windowLabel: WindowLabel, suppliedDb?: Db): Promise<Platform> {
  const db = suppliedDb ?? (await createWebDb({ seed: windowLabel === 'main' }));
  const channel = new BroadcastChannel('basquiat');
  type EventName = keyof AppEvents;
  type Envelope = { name: EventName; payload: AppEvents[EventName] };
  const listeners = new Map<EventName, Set<(payload: AppEvents[EventName]) => void>>();
  const dispatch = ({ name, payload }: Envelope) => {
    for (const handler of [...(listeners.get(name) ?? [])]) handler(payload);
  };
  channel.onmessage = (event: MessageEvent<Envelope>) => dispatch(event.data);
  window.addEventListener('pagehide', () => channel.close(), { once: true });
  const preferences: { autostart: boolean; trayVisible: boolean; shortcuts: ShortcutConfig } = {
    autostart: false,
    trayVisible: true,
    shortcuts: { quickNote: 'Control+Alt+N', quickTask: 'Control+Alt+T' },
  };
  const unavailable = async (): Promise<never> => {
    throw new Error('Not available in web mode');
  };
  const platform: Platform = {
    kind: 'web',
    windowLabel,
    db,
    events: {
      async emit(name, payload) {
        dispatch({ name, payload });
        channel.postMessage({ name, payload });
      },
      async listen(name, handler) {
        const callback = handler as (payload: AppEvents[EventName]) => void;
        let handlers = listeners.get(name);
        if (!handlers) {
          handlers = new Set();
          listeners.set(name, handlers);
        }
        handlers.add(callback);
        return () => {
          handlers.delete(callback);
          if (handlers.size === 0) listeners.delete(name);
        };
      },
    },
    keychain: {
      async getApiKey() {
        return localStorage.getItem('dev.anthropicKey');
      },
      async setApiKey(key) {
        localStorage.setItem('dev.anthropicKey', key);
      },
      async deleteApiKey() {
        localStorage.removeItem('dev.anthropicKey');
      },
    },
    capture: { show: (mode) => platform.events.emit('capture://open', { mode }), async hide() {} },
    main: {
      async show(route) {
        if (route) await platform.events.emit('main://navigate', { route });
      },
    },
    shortcuts: {
      async update(config) {
        preferences.shortcuts = { ...config };
        return { ok: true };
      },
    },
    autostart: {
      async isEnabled() {
        return preferences.autostart;
      },
      async setEnabled(enabled) {
        preferences.autostart = enabled;
      },
    },
    tray: {
      async setVisible(visible) {
        preferences.trayVisible = visible;
      },
    },
    files: {
      async saveText({ defaultName, content }) {
        const url = URL.createObjectURL(new Blob([content], { type: 'text/plain;charset=utf-8' }));
        const link = document.createElement('a');
        link.href = url;
        link.download = defaultName;
        document.body.append(link);
        link.click();
        link.remove();
        setTimeout(() => URL.revokeObjectURL(url), 0);
        return defaultName;
      },
      async pickDirectory() {
        return null;
      },
      writeFiles: unavailable,
      revealInFinder: unavailable,
    },
    backup: {
      now: unavailable,
      async last() {
        return null;
      },
    },
    async dbPath() {
      return ':memory:';
    },
    wispr: createWebWispr(Date.now()),
    attachments: createWebAttachments(),
    async signalReady() {
      await platform.events.emit('app://ready', {});
    },
    async quit() {},
    async quitReady() {},
    async openExternal(url) {
      window.open(url, '_blank', 'noopener,noreferrer');
    },
  };
  return platform;
}
