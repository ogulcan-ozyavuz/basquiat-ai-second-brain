import type { Id, NoteFilter } from '../data/types';

/** What the right panel (Graph / Ask AI / Links) is looking at — set by the center column's route (DESIGN §7.2). */
export type PanelContext = { kind: 'note'; noteId: Id; projectId: Id | null } | { kind: 'list'; filter: NoteFilter };

export type SettingsSection = 'general' | 'shortcuts' | 'ai' | 'categories' | 'team' | 'data';
