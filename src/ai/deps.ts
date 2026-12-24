import type { AiClient } from './types';
import type { Repos } from '../data/repos/types';
import type { IsoDate, NoteDetail } from '../data/types';
export type AiDeps = {
  client: AiClient;
  repos: Repos;
  models: { fast: string; smart: string };
  now(): number;
  today(): IsoDate;
  timeZone: string;
};
export const visible = (note: NoteDetail | null): note is NoteDetail =>
  !!note && !note.aiExcluded && note.deletedAt === null;
export const truncate = (text: string, limit: number) =>
  text.length > limit ? text.slice(0, Math.max(0, limit - 12)) + '\n[truncated]' : text;
export const errorText = (error: unknown) => (error instanceof Error ? error.message : 'AI request failed');
export const cached = (text: string) => ({
  type: 'text' as const,
  text,
  cache_control: { type: 'ephemeral' as const },
});
