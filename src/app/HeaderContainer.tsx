import {
  FileText,
  FileUp,
  FolderKanban,
  Mic,
  NotebookText,
  PanelRight,
  Plus,
  Shapes,
  SquareCheckBig,
  Trash2,
  UserRound,
  UsersRound,
  Waypoints,
} from 'lucide-react';
import { useLocation } from 'react-router';
import { useRepoQuery } from '../data/query';
import { IconButton, ObsidianButton } from '../design';
import { HeaderBar, Breadcrumb } from './layout';
import { SaveStatus } from './SaveStatus';
import { ShortcutKeys } from './ShortcutKeys';
import { shortcutLabel } from './keymap';
import { useKeymap } from './useKeymap';
export function HeaderContainer({ onNew, onPanel, onExport }: { onNew(): void; onPanel(): void; onExport(): void }) {
  const { pathname } = useLocation();
  const keymap = useKeymap();
  const [, kind, id] = pathname.split('/');
  const detail = useRepoQuery(
    ['shell', 'breadcrumb', kind, id],
    ['notes', 'categories', 'projects', 'people'],
    async (r) => {
      if (kind === 'note') {
        const note = await r.notes.get(id);
        const category = note?.categoryId ? await r.categories.get(note.categoryId) : null;
        const project = note?.projectId ? await r.projects.get(note.projectId) : null;
        return [
          { label: category?.name ?? 'All notes', href: category ? `#/category/${category.id}` : '#/notes' },
          {
            label: project?.name ?? note?.title ?? 'Untitled note',
            href: project ? `#/project/${project.id}` : undefined,
          },
        ];
      }
      if (kind === 'category')
        return [{ label: 'Categories' }, { label: (await r.categories.get(id))?.name ?? 'Category' }];
      if (kind === 'project') return [{ label: 'Projects' }, { label: (await r.projects.get(id))?.name ?? 'Project' }];
      if (kind === 'person')
        return [{ label: 'Team', href: '#/team' }, { label: (await r.people.get(id))?.name ?? 'Person' }];
      return [
        {
          label: ['tasks', 'team'].includes(kind) ? 'Tasks' : 'Library',
          href: ['tasks', 'team'].includes(kind) ? '#/tasks' : '#/notes',
        },
        {
          label:
            (
              {
                tasks: 'My tasks',
                team: 'Team',
                graph: 'Graph',
                trash: 'Trash',
                dictations: 'Dictations',
              } as Record<string, string>
            )[kind] ?? 'All notes',
        },
      ];
    },
  );
  const task = kind === 'tasks' || kind === 'team';
  // DESIGN §6.2: the leading IconButton shows the current view's icon (DESIGN §3.7 icon map).
  const ViewIcon =
    (
      {
        tasks: SquareCheckBig,
        team: UsersRound,
        graph: Waypoints,
        trash: Trash2,
        dictations: Mic,
        category: Shapes,
        project: FolderKanban,
        person: UserRound,
      } as Record<string, typeof FileText>
    )[kind] ?? NotebookText;
  return (
    <HeaderBar
      icon={<ViewIcon size={18} strokeWidth={1.75} />}
      breadcrumb={
        <>
          <Breadcrumb items={detail.data ?? [{ label: 'Library' }, { label: 'All notes' }]} />
          {kind === 'note' && <SaveStatus key={id} noteId={id} />}
        </>
      }
      actions={
        <>
          {kind === 'note' && (
            <IconButton label="Export as Markdown" onClick={onExport}>
              <FileUp size={18} strokeWidth={1.75} />
            </IconButton>
          )}
          {kind !== 'graph' && kind !== 'trash' && (
            <IconButton label="Toggle right panel" shortcut={shortcutLabel(keymap.panel)} onClick={onPanel}>
              <PanelRight size={18} strokeWidth={1.75} />
            </IconButton>
          )}
          <ObsidianButton size="lg" onClick={onNew} icon={<Plus size={16} strokeWidth={1.75} />}>
            {task ? 'New task' : 'New note'}
            {!task && <ShortcutKeys inverse value={keymap['new-note']} />}
          </ObsidianButton>
        </>
      }
    />
  );
}
