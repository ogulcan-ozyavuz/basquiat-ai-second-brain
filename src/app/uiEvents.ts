// Lead-owned contract: in-window UI events between features that don't import each other.
// Cross-window data changes use platform events (`db://changed`), not these.
import type { Id } from '../data/types';

export interface UiEvents {
  /** Links tab → note view: insert a wikilink to `targetNoteId` at the editor cursor of `noteId`. */
  'basquiat:insert-link': { noteId: Id; targetNoteId: Id; title: string };
  /** Note view → header breadcrumb: autosave state of the open note (DESIGN §8.2). */
  'basquiat:save-status': { noteId: Id; status: 'saving' | 'saved' | 'idle' };
  /** Header "New task" on board routes → the board's To do column opens its QuickAddTask (DESIGN §6.2). */
  'basquiat:quick-add-task': Record<string, never>;
  /** "Ask your notes" shortcut → the Ask AI panel focuses its composer (DESIGN §8.6). */
  'basquiat:focus-ask': Record<string, never>;
  /** "AI command bar" shortcut → the open note focuses its AI command bar (DESIGN §6.7). */
  'basquiat:focus-command': Record<string, never>;
  /** "Find in note" shortcut → the open note shows its find bar. */
  'basquiat:find': Record<string, never>;
}

export function emitUiEvent<K extends keyof UiEvents>(name: K, detail: UiEvents[K]): void {
  window.dispatchEvent(new CustomEvent(name, { detail }));
}

/** Subscribes to a UI event; returns the unsubscribe function. */
export function onUiEvent<K extends keyof UiEvents>(name: K, handler: (detail: UiEvents[K]) => void): () => void {
  const listener = (event: Event) => handler((event as CustomEvent<UiEvents[K]>).detail);
  window.addEventListener(name, listener);
  return () => window.removeEventListener(name, listener);
}
