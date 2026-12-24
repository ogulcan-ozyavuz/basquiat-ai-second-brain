import type { LocalSubgraph } from './repos/types';

/** Undirected, breadth-first neighborhood; preserve original node/edge ordering. */
export const localSubgraph: LocalSubgraph = (graph, rootNodeId, depth) => {
  const nodes = new Set(graph.nodes.map((node) => node.id));
  if (!nodes.has(rootNodeId)) return { nodes: [], edges: [] };
  const adjacency = new Map<string, string[]>();
  for (const edge of graph.edges) {
    if (!nodes.has(edge.source) || !nodes.has(edge.target)) continue;
    const from = adjacency.get(edge.source) ?? [];
    from.push(edge.target);
    adjacency.set(edge.source, from);
    const to = adjacency.get(edge.target) ?? [];
    to.push(edge.source);
    adjacency.set(edge.target, to);
  }
  const maxDepth = Number.isFinite(depth) ? Math.max(1, Math.min(3, Math.floor(depth))) : 2;
  const visited = new Set([rootNodeId]);
  let frontier = [rootNodeId];
  for (let level = 0; level < maxDepth && frontier.length; level++) {
    const next: string[] = [];
    for (const id of frontier)
      for (const neighbor of adjacency.get(id) ?? []) {
        if (visited.has(neighbor)) continue;
        visited.add(neighbor);
        next.push(neighbor);
      }
    frontier = next;
  }
  return {
    nodes: graph.nodes.filter((node) => visited.has(node.id)),
    edges: graph.edges.filter((edge) => visited.has(edge.source) && visited.has(edge.target)),
  };
};
