import type { GraphData, GraphNodeKind, NoteFilter } from '../../data/types';
import { localSubgraph } from '../../data/graph';
export interface GraphFilters {
  kinds: GraphNodeKind[];
  categoryIds: string[];
  days: number;
  depth: number;
}
export const defaultFilters: GraphFilters = {
  kinds: ['note', 'project', 'person'],
  categoryIds: [],
  days: 0,
  depth: 2,
};
/**
 * Applies node-kind, category, time and scope filters first, then (local mode) walks `depth` hops from `root` over
 * what remains — so hidden hubs (e.g. categories, topics) never pull unrelated notes into the neighbourhood.
 * The root note always stays visible.
 */
export function filterGraph(
  graph: GraphData,
  filters: GraphFilters,
  root?: string,
  now = Date.now(),
  scope?: NoteFilter,
): GraphData {
  const scopedNotes =
    scope?.projectId || scope?.personId
      ? new Set(
          graph.edges
            .filter((e) => e.target === `project:${scope.projectId}` || e.target === `person:${scope.personId}`)
            .map((e) => e.source),
        )
      : null;
  const nodes = graph.nodes.filter(
    (n) =>
      n.id === root ||
      (filters.kinds.includes(n.kind) &&
        (n.kind !== 'note' ||
          ((!scopedNotes || scopedNotes.has(n.id)) &&
            (scope?.categoryId === undefined || n.categoryId === scope.categoryId) &&
            (!filters.categoryIds.length || filters.categoryIds.includes(n.categoryId ?? '')) &&
            (!filters.days || (n.createdAt ?? 0) >= now - filters.days * 86400000) &&
            (scope?.from === undefined || (n.createdAt ?? 0) >= scope.from) &&
            (scope?.to === undefined || (n.createdAt ?? 0) <= scope.to)))),
  );
  const ids = new Set(nodes.map((n) => n.id));
  const filtered = { nodes, edges: graph.edges.filter((e) => ids.has(e.source) && ids.has(e.target)) };
  return root && ids.has(root) ? localSubgraph(filtered, root, filters.depth) : filtered;
}
