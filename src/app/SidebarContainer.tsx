import { useState, type DragEvent } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { FileText, Mic, SquareCheck, Users, Network, Settings2, Keyboard, Trash2, Power } from 'lucide-react';
import { useRepoQuery, useRepos } from '../data/query';
import { Avatar, Kbd, MenuItem, MenuSeparator, toast } from '../design';
import { getPlatform } from '../platform';
import { Sidebar, NavItem, NavSection, UserCard } from './layout';
import { ShortcutKeys } from './ShortcutKeys';
import { useKeymap } from './useKeymap';
import type { LayoutState } from './useLayoutState';
export function SidebarContainer({
  state,
  update,
  onSearch,
  onSettings,
}: {
  state: LayoutState;
  update(patch: Partial<LayoutState>): void;
  onSearch(): void;
  onSettings(section?: string): void;
}) {
  const repos = useRepos();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const keymap = useKeymap();
  const [archived, setArchived] = useState(false);
  const [hover, setHover] = useState<string | null>(null);
  const data = useRepoQuery(
    ['shell', 'sidebar', archived],
    ['categories', 'projects', 'people', 'notes', 'tasks', 'settings'],
    async (r) => ({
      categories: await r.categories.list(),
      projects: await r.projects.list({ status: archived ? 'all' : 'active' }),
      people: await r.people.list({ teamOnly: true }),
      count: await r.notes.count({}),
      dictations: await r.notes.count({ sourceDetail: 'wispr' }),
      wispr: await r.settings.get('wispr.enabled', false),
      tasks: await r.tasks.board({ scope: 'mine' }),
    }),
  );
  const profile = useRepoQuery(['shell', 'profile'], ['settings'], async (r) => ({
    name: await r.settings.get('profile.name', 'Me'),
    email: await r.settings.get('profile.email', 'Local workspace'),
  }));
  function section(title: string, children: React.ReactNode, add?: () => void) {
    return (
      <NavSection
        key={title}
        title={title}
        open={state.sections[title] ?? true}
        onOpenChange={(open) => update({ sections: { ...state.sections, [title]: open } })}
        onAdd={add}
      >
        {children}
      </NavSection>
    );
  }
  async function drop(event: DragEvent, kind: 'categoryId' | 'projectId', id: string, name: string) {
    event.preventDefault();
    setHover(null);
    const noteId = event.dataTransfer.getData('application/x-basquiat-note');
    if (!noteId) return;
    try {
      await repos.notes.setFiling(noteId, { [kind]: id }, 'user');
      toast({ message: `Moved to ${name}`, tone: 'success' });
    } catch {
      toast({ message: 'Could not move note', tone: 'warning' });
    }
  }
  function filingRow(
    item: { id: string; name: string; color: Parameters<typeof NavItem>[0]['color']; noteCount: number },
    kind: 'category' | 'project',
  ) {
    const route = `/${kind}/${item.id}`;
    return (
      <div
        key={item.id}
        onDragLeave={() => setHover(null)}
        className={hover === route ? 'rounded-pill outline-2 outline-dashed outline-ink' : ''}
      >
        <NavItem
          label={item.name}
          color={item.color}
          count={item.noteCount}
          active={pathname === route}
          onClick={() => navigate(route)}
          onDragOver={(event) => {
            if (event.dataTransfer.types.includes('application/x-basquiat-note')) {
              event.preventDefault();
              setHover(route);
            }
          }}
          onDrop={(event) => void drop(event, kind === 'category' ? 'categoryId' : 'projectId', item.id, item.name)}
        />
      </div>
    );
  }
  return (
    <>
      <Sidebar
        collapsed={state.sidebar}
        onToggle={() => update({ sidebar: !state.sidebar })}
        onSearch={onSearch}
        user={
          <UserCard
            name={profile.data?.name ?? 'Me'}
            email={profile.data?.email ?? 'Local workspace'}
            menu={
              <>
                <MenuItem onSelect={() => onSettings()}>
                  <Settings2 size={16} strokeWidth={1.75} className="text-fg-2" />
                  <span className="flex-1">Settings</span>
                  <ShortcutKeys value={keymap.settings} />
                </MenuItem>
                <MenuItem onSelect={() => onSettings('shortcuts')}>
                  <Keyboard size={16} strokeWidth={1.75} className="text-fg-2" />
                  Keyboard shortcuts
                </MenuItem>
                <MenuItem onSelect={() => navigate('/trash')}>
                  <Trash2 size={16} strokeWidth={1.75} className="text-fg-2" />
                  Trash
                </MenuItem>
                <MenuSeparator />
                <MenuItem onSelect={() => void getPlatform().quit()}>
                  <Power size={16} strokeWidth={1.75} className="text-fg-2" />
                  <span className="flex-1">Quit Basquiat</span>
                  <Kbd>⌘</Kbd>
                  <Kbd>Q</Kbd>
                </MenuItem>
              </>
            }
          />
        }
      >
        {section(
          'Library',
          [
            ['All notes', '/notes', FileText, data.data?.count],
            // PRODUCT F16: shown once Wispr Flow is connected, and kept while dictation notes exist.
            ...(data.data?.wispr || data.data?.dictations
              ? [['Dictations', '/dictations', Mic, data.data.dictations]]
              : []),
            ['My tasks', '/tasks', SquareCheck, data.data?.tasks.filter((t) => t.status !== 'done').length],
            ['Team', '/team', Users],
            ['Graph', '/graph', Network],
          ].map(([label, route, Icon, count]) => {
            const Glyph = Icon as typeof FileText;
            return (
              <NavItem
                key={String(route)}
                label={String(label)}
                active={pathname === route || (route === '/notes' && pathname.startsWith('/note/'))}
                count={count as number | undefined}
                icon={<Glyph size={18} strokeWidth={1.75} />}
                onClick={() => navigate(String(route))}
              />
            );
          }),
        )}
        {section(
          'Categories',
          data.data?.categories.map((item) => filingRow(item, 'category')),
          () => onSettings('categories'),
        )}
        {section(
          'Projects',
          <>
            {data.data?.projects.map((item) => filingRow(item, 'project'))}
            <button className="nt-rail-hide px-3 py-2 text-small text-fg-3" onClick={() => setArchived(!archived)}>
              {archived ? 'Hide archived' : 'Show archived'}
            </button>
          </>,
        )}
        {section(
          'Team',
          data.data?.people.map((person) => (
            <NavItem
              key={person.id}
              label={person.name}
              avatar={<Avatar name={person.name} color={person.color} size={24} />}
              count={person.openTaskCount}
              active={pathname === `/person/${person.id}`}
              onClick={() => navigate(`/person/${person.id}`)}
            />
          )),
          () => onSettings('team'),
        )}
      </Sidebar>
    </>
  );
}
