import type { Id, PaletteKey, PersonRef } from '../../data/types';

export type NoteSuggestion = { id: Id; title: string; updatedAt: number; color?: PaletteKey | null };
export type EditorSuggestionSource = {
  people(query: string): Promise<PersonRef[]>;
  notes(query: string): Promise<NoteSuggestion[]>;
};
export type WikilinkTarget = { title: string; noteId: Id | null };
export type WikilinkInsertionTarget = { title: string; noteId: Id; color?: PaletteKey | null };
export type NoteEditorHandle = {
  focus(): void;
  find(query: string): number;
  clearFind(): void;
  insertText(text: string): void;
  insertWikilink(target: WikilinkInsertionTarget): void;
  /** Inserts stored images (canonical `src`s) at the cursor, in order. Ignored when read-only. */
  insertImages(srcs: string[]): void;
};
/** Image support for an editor (PRODUCT F4 §9); editors without it ignore pasted and dropped images. */
export type EditorImageSource = {
  /** Stores an image and returns its canonical Markdown `src` (`attachments/<name>`). Rejects with a message. */
  save(file: Blob): Promise<string>;
  /** URL the webview can load for a `src`. */
  displayUrl(src: string): string;
};
export type NoteEditorProps = {
  valueMd: string;
  onChange(md: string, meta: { wikilinkTargets: WikilinkTarget[] }): void;
  suggestions: EditorSuggestionSource;
  variant: 'note' | 'capture' | 'compact';
  placeholder?: string;
  autoFocus?: boolean;
  editable?: boolean;
  onSubmit?(): void;
  onBlur?(): void;
  initialWikilinkTargets?: Array<WikilinkTarget & { color?: PaletteKey | null }>;
  className?: string;
  images?: EditorImageSource;
};
