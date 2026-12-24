import { useLocation } from 'react-router';
import { Link2, Sparkles, Waypoints } from 'lucide-react';
import { useRepoQuery } from '../data/query';
import { FolderTabs } from '../design';
import { GraphPanel } from '../features/graph/GraphPanel';
import { AskAIPanel } from '../features/ask/AskAIPanel';
import { LinksPanel } from '../features/links/LinksPanel';
import type { PanelContext } from './context';
export function RightPanel({ tab, onTabChange }: { tab: string; onTabChange(tab: string): void }) {
  const { pathname } = useLocation();
  const [, kind, id] = pathname.split('/');
  const note = useRepoQuery(['shell', 'panel-note', id], ['notes'], (r) =>
    kind === 'note' ? r.notes.get(id) : Promise.resolve(null),
  );
  const context: PanelContext =
    kind === 'note'
      ? { kind: 'note', noteId: id, projectId: note.data?.projectId ?? null }
      : {
          kind: 'list',
          filter:
            kind === 'category'
              ? { categoryId: id }
              : kind === 'project'
                ? { projectId: id }
                : kind === 'person'
                  ? { personId: id }
                  : {},
        };
  const selected = tab === 'links' && kind !== 'note' ? 'graph' : tab;
  return (
    <FolderTabs
      label="Note context"
      value={selected}
      onValueChange={onTabChange}
      items={[
        {
          value: 'graph',
          label: 'Graph',
          icon: <Waypoints size={16} strokeWidth={1.75} />,
          content: <GraphPanel context={context} />,
        },
        {
          value: 'ask',
          label: 'Ask AI',
          icon: <Sparkles size={16} strokeWidth={1.75} />,
          content: <AskAIPanel context={context} />,
        },
        {
          value: 'links',
          label: 'Links',
          icon: <Link2 size={16} strokeWidth={1.75} />,
          disabled: kind !== 'note',
          content: kind === 'note' ? <LinksPanel noteId={id} /> : null,
        },
      ]}
    />
  );
}
