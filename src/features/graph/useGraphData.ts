import { useRepoQuery } from '../../data/query';
export function useGraphData() {
  return useRepoQuery(
    ['graph'],
    ['notes', 'projects', 'people', 'categories', 'topics', 'note_people', 'note_topics', 'note_links'],
    (repos) => repos.graph.build(),
  );
}
