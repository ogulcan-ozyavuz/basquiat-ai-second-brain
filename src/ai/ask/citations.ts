import type { Citation } from '../../data/types';
export function parseCitations(text: string, allowed: Citation[]) {
  const citations: Citation[] = [];
  const keys = new Set(allowed.map((c) => c.kind + ':' + c.id));
  return {
    text: text.replace(/\[\[cite:(note|task):([^\]]+)\]\]/g, (_match, kind: 'note' | 'task', id: string) => {
      if (!keys.has(kind + ':' + id)) return '';
      let index = citations.findIndex((c) => c.kind === kind && c.id === id);
      if (index < 0) {
        index = citations.length;
        citations.push({ kind, id });
      }
      return '[' + (index + 1) + ']';
    }),
    citations,
  };
}
