import type { TopicsRepo, RepoContext } from './types';

export function createTopicsRepo(ctx: RepoContext): TopicsRepo {
  return {
    top: (limit) =>
      ctx.db.select(
        'SELECT t.id,t.name,count(*) AS noteCount FROM topics t JOIN note_topics nt ON nt.topic_id=t.id JOIN notes n ON n.id=nt.note_id WHERE n.deleted_at IS NULL GROUP BY t.id ORDER BY noteCount DESC,t.name LIMIT ?',
        [limit],
      ),
  };
}
