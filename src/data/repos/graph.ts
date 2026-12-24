import type { GraphNode, GraphEdge } from '../types';
import type { GraphRepo, RepoContext } from './types';

export function createGraphRepo(ctx: RepoContext): GraphRepo {
  return {
    async build() {
      const rows = await ctx.db.select<Omit<GraphNode, 'pinned'> & { pinned: number }>(`
        WITH live_notes AS (SELECT * FROM notes WHERE deleted_at IS NULL)
        SELECT 'note:' || n.id AS id, 'note' AS kind, n.id AS entityId, n.title AS label,
          c.color, 1 AS weight, n.pinned, n.created_at AS createdAt, n.category_id AS categoryId
          FROM live_notes n LEFT JOIN categories c ON c.id = n.category_id
        UNION ALL
        SELECT 'project:' || p.id, 'project', p.id, p.name, p.color, COUNT(n.id), 0, NULL, NULL
          FROM projects p LEFT JOIN live_notes n ON n.project_id = p.id WHERE p.status = 'active' GROUP BY p.id
        UNION ALL
        SELECT 'category:' || c.id, 'category', c.id, c.name, c.color, COUNT(n.id), 0, NULL, NULL
          FROM categories c LEFT JOIN live_notes n ON n.category_id = c.id WHERE c.archived_at IS NULL GROUP BY c.id
        UNION ALL
        SELECT 'person:' || p.id, 'person', p.id, p.name, p.color, COUNT(n.id), 0, NULL, NULL
          FROM people p LEFT JOIN note_people np ON np.person_id = p.id LEFT JOIN live_notes n ON n.id = np.note_id
          WHERE p.archived_at IS NULL GROUP BY p.id HAVING COUNT(n.id) >= 2 OR p.is_team_member = 1
        UNION ALL
        SELECT 'topic:' || t.id, 'topic', t.id, t.name, NULL, COUNT(n.id), 0, NULL, NULL
          FROM topics t JOIN note_topics nt ON nt.topic_id = t.id JOIN live_notes n ON n.id = nt.note_id
          GROUP BY t.id HAVING COUNT(n.id) >= 3`);
      const nodes: GraphNode[] = rows.map((row) => ({ ...row, pinned: row.pinned === 1 }));
      const ids = new Set(nodes.map((node) => node.id));
      const edges = await ctx.db.select<GraphEdge>(`
        SELECT 'note:' || id AS source, 'project:' || project_id AS target, 'project' AS kind
          FROM notes WHERE deleted_at IS NULL AND project_id IS NOT NULL
        UNION ALL SELECT 'note:' || id, 'category:' || category_id, 'category'
          FROM notes WHERE deleted_at IS NULL AND category_id IS NOT NULL
        UNION ALL SELECT 'note:' || note_id, 'person:' || person_id, 'person' FROM note_people
        UNION ALL SELECT 'note:' || note_id, 'topic:' || topic_id, 'topic' FROM note_topics
        UNION ALL SELECT 'note:' || src_id, 'note:' || dst_id, kind FROM note_links
          WHERE status = 'active' AND dst_id IS NOT NULL`);
      return { nodes, edges: edges.filter((edge) => ids.has(edge.source) && ids.has(edge.target)) };
    },
  };
}
