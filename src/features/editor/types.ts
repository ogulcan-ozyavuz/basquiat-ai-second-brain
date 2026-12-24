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
};
