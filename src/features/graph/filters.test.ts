import { describe, it, expect } from 'vitest';
import type { GraphData, GraphNode } from '../../data/types';
import { filterGraph, defaultFilters } from './filters';
import { nodeRadius, labelVisible } from './paint';
const node = (id: string, kind: GraphNode['kind'], extra: Partial<GraphNode> = {}): GraphNode => ({
  id,
  entityId: id,
  kind,
  label: id,
  color: 'violet',
  weight: 1,
  pinned: false,
  createdAt: 100,
  categoryId: null,
  ...extra,
});
const graph: GraphData = {
  nodes: [
    node('n', 'note', { categoryId: 'c', createdAt: 1000 }),
    node('old', 'note', { createdAt: 0 }),
    node('p', 'project'),
    node('other', 'note', { categoryId: 'c', createdAt: 1000 }),
  ],
  edges: [
    { source: 'n', target: 'p', kind: 'project' },
    { source: 'p', target: 'old', kind: 'project' },
    { source: 'old', target: 'other', kind: 'wikilink' },
  ],
};
describe('graph selection', () => {
  it('filters_by_kind_category_time', () => {
    const result = filterGraph(graph, { ...defaultFilters, categoryIds: ['c'], days: 7 }, undefined, 1000);
    expect(result.nodes.map((n) => n.id)).toEqual(['n', 'p', 'other']);
    expect(result.edges).toHaveLength(1);
    expect(filterGraph(graph, { ...defaultFilters, kinds: ['note'] }).edges).toHaveLength(1);
  });
  it('filters time without dropping shared hubs', () => {
    expect(filterGraph(graph, { ...defaultFilters, days: 7 }, undefined, 604800500).nodes.map((n) => n.id)).toEqual([
      'n',
      'p',
      'other',
    ]);
  });
  it('local_mode_depth', () => {
    for (const [depth, expected] of [
      [1, ['n', 'p']],
      [2, ['n', 'old', 'p']],
      [3, ['n', 'old', 'p', 'other']],
    ] as const)
      expect(filterGraph(graph, { ...defaultFilters, depth }, 'n').nodes.map((n) => n.id)).toEqual(expected);
  });
  it('node_radius_formulas', () => {
    expect(nodeRadius(node('n', 'note'))).toBe(3.5);
    expect(nodeRadius(node('n', 'note', { pinned: true }))).toBe(4.5);
    expect(nodeRadius(node('p', 'project', { weight: 100 }))).toBe(26);
    expect(nodeRadius(node('p', 'person', { weight: 4 }))).toBe(10.2);
    expect(nodeRadius(node('c', 'category', { weight: 4 }))).toBe(13.6);
    expect(nodeRadius(node('t', 'topic'))).toBe(4);
  });
  it('hub_label_visibility_rules', () => {
    expect(labelVisible('project', 0.4, false, 2000)).toBe(true);
    expect(labelVisible('person', 1, false, 30)).toBe(false);
    expect(labelVisible('person', 1.2, false, 30)).toBe(true);
    expect(labelVisible('person', 0.4, true, 30)).toBe(true);
    expect(labelVisible('note', 2, true, 1501)).toBe(false);
    expect(labelVisible('note', 1.6, false, 30)).toBe(true);
  });
});
