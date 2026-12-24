import type { Platform } from '../platform/types';

// Work that must finish before the process exits: the open note's autosave, capture drafts (PRODUCT §14,
// AC4.1). Every quit path (⌘Q, tray, user menu) goes through Rust, which asks each window and waits.
const tasks = new Set<() => Promise<unknown>>();

/** Registers a flush to run when the app is asked to quit. Returns the unregister function. */
export function onBeforeQuit(task: () => Promise<unknown>): () => void {
  tasks.add(task);
  return () => {
    tasks.delete(task);
  };
}

/** Each window calls this once at startup. A failed flush doesn't block quitting; Rust also times out. */
export function installQuitHandler(platform: Platform): Promise<() => void> {
  return platform.events.listen('app://quit-requested', () => {
    void Promise.allSettled([...tasks].map((task) => task())).then(() => platform.quitReady());
  });
}
