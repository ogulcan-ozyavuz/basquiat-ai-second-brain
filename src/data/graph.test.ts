import { expect, test } from 'vitest';
import type { GraphData } from './types';
import { localSubgraph } from './graph';
test('local_subgraph_depth_1_2_3 uses undirected BFS without dangling edges', () => {
  const graph: GraphData = {
    nodes: ['a', 'b', 'c', 'd', 'isolated'].map((id) => ({
      id,
      entityId: id,
      label: id,
      kind: 'note',
      color: null,
      weight: 1,
      pinned: false,
      createdAt: 0,
      categoryId: null,
    })),
    edges: [
      { source: 'a', target: 'b', kind: 'ai' },
      { source: 'c', target: 'b', kind: 'ai' },
      { source: 'c', target: 'd', kind: 'ai' },
    ],
  };
  expect(localSubgraph(graph, 'a', 1).nodes.map((n) => n.id)).toEqual(['a', 'b']);
  expect(localSubgraph(graph, 'a', 2).nodes.map((n) => n.id)).toEqual(['a', 'b', 'c']);
  expect(localSubgraph(graph, 'a', 3).nodes.map((n) => n.id)).toEqual(['a', 'b', 'c', 'd']);
  expect(localSubgraph(graph, 'a', 2).edges).toHaveLength(2);
  expect(localSubgraph(graph, 'missing', 2)).toEqual({ nodes: [], edges: [] });
  expect(localSubgraph(graph, 'isolated', 3).nodes).toHaveLength(1);
});
