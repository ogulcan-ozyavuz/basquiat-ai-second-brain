import { useEffect, useState, type ReactNode } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import {
  CornerDownRight,
  Download,
  NotebookText,
  PanelLeft,
  PanelRight,
  Search,
  Settings2,
  Sparkles,
  SquareCheckBig,
  SquarePen,
  UsersRound,
  Waypoints,
  type LucideIcon,
} from 'lucide-react';
import { useLocation, useNavigate } from 'react-router';
import { useRepoQuery } from '../../data/query';
import { Avatar, identityVar, Kbd } from '../../design';
import { useCommand } from '../../app/CommandContext';
import { DEFAULT_KEYMAP, type AppActionId } from '../../app/keymap';
import { useKeymap } from '../../app/useKeymap';
import { ShortcutKeys } from '../../app/ShortcutKeys';
import { paletteCommands } from './commands';

const COMMAND_ICONS: Record<string, LucideIcon> = {
  'new-note': SquarePen,
  'new-task': SquareCheckBig,
  '/notes': NotebookText,
  '/tasks': SquareCheckBig,
  '/team': UsersRound,
  '/graph': Waypoints,
  sidebar: PanelLeft,
  panel: PanelRight,
  settings: Settings2,
  reorganize: Sparkles,
  export: Download,
};

function HighlightedSnippet({ text, ranges }: { text: string; ranges: Array<[number, number]> }) {
  const parts: ReactNode[] = [];
  let offset = 0;
  for (const [start, end] of ranges) {
    parts.push(
      text.slice(offset, start),
      <mark key={start} className="rounded-xs bg-id-amber/22 font-semibold text-fg">
        {text.slice(start, end)}
      </mark>,
    );
    offset = end;
  }
  parts.push(text.slice(offset));
  return <>{parts}</>;
}

export function CommandPalette({ open, onOpenChange }: { open: boolean; onOpenChange(open: boolean): void }) {
  const [query, setQuery] = useState('');
  const [index, setIndex] = useState(0);
  const navigate = useNavigate();
  const command = useCommand();
  const location = useLocation();
  const keymap = useKeymap();
  useEffect(() => {
    if (open) {
      setQuery('');
      setIndex(0);
    }
  }, [open]);
  const results = useRepoQuery(
    ['palette', query],
    ['notes', 'tasks', 'projects', 'people', 'note_topics', 'topics'],
    (r) => r.search.palette(query),
    { enabled: open && !!query.trim() },
  );
  const groups: Array<{
    title: string;
    rows: Array<{ id: string; label: string; secondary: ReactNode; shortcut: ReactNode; lead: ReactNode }>;
  }> = [
    {
      title: 'Notes',
      rows: (results.data?.notes ?? []).map((n) => ({
        id: `/note/${n.noteId}`,
        label: n.title || 'Untitled note',
        secondary: <HighlightedSnippet text={n.snippet} ranges={n.highlights} />,
        shortcut: '',
        lead: <NotebookText size={16} strokeWidth={1.75} className="text-fg-2" />,
      })),
    },
    {
      title: 'Tasks',
      rows: (results.data?.tasks ?? []).map((t) => ({
        id: `${t.assignee ? '/team' : '/tasks'}?task=${t.id}`,
        label: t.title,
        secondary: t.status.replaceAll('_', ' '),
        shortcut: '',
        lead: <SquareCheckBig size={16} strokeWidth={1.75} className="text-fg-2" />,
      })),
    },
    {
      title: 'Projects & people',
      rows: [
        ...(results.data?.projects ?? []).map((p) => ({
          id: `/project/${p.id}`,
          label: p.name,
          secondary: 'Project',
          shortcut: '',
          lead: <span className="mx-1 size-2 rounded-full" style={{ background: identityVar(p.color) }} />,
        })),
        ...(results.data?.people ?? []).map((p) => ({
          id: `/person/${p.id}`,
          label: p.name,
          secondary: 'Person',
          shortcut: '',
          lead: <Avatar name={p.name} color={p.color} size={20} />,
        })),
      ],
    },
    {
      title: 'Commands',
      rows: paletteCommands(query)
        .filter((c) => !['export', 'reorganize'].includes(c.id) || location.pathname.startsWith('/note/'))
        .map((c) => {
          const Icon = COMMAND_ICONS[c.id] ?? CornerDownRight;
          return {
            ...c,
            secondary: '',
            shortcut: Object.hasOwn(DEFAULT_KEYMAP, c.id) ? <ShortcutKeys value={keymap[c.id as AppActionId]} /> : null,
            lead: <Icon size={16} strokeWidth={1.75} className="text-fg-3" />,
          };
        }),
    },
  ];
  const rows = groups.flatMap((group) => group.rows);
  const activeIndex = Math.min(index, Math.max(0, rows.length - 1));
  useEffect(() => {
    document.getElementById(`palette-row-${activeIndex}`)?.scrollIntoView?.({ block: 'nearest' });
  }, [activeIndex]);
  function choose(id: string) {
    onOpenChange(false);
    if (id.startsWith('/')) navigate(id);
    else command(id);
  }
  let offset = 0;
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/12" />
        <Dialog.Content
          aria-describedby={undefined}
          className="fixed top-[18%] left-1/2 z-50 w-160 max-w-[calc(100vw-48px)] -translate-x-1/2 overflow-hidden rounded-xl border border-line bg-surface shadow-e3"
          onKeyDown={(event) => {
            if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
              event.preventDefault();
              setIndex(
                rows.length ? (activeIndex + (event.key === 'ArrowDown' ? 1 : rows.length - 1)) % rows.length : 0,
              );
            }
            if (event.key === 'Enter' && rows[activeIndex]) {
              event.preventDefault();
              choose(rows[activeIndex].id);
            }
          }}
        >
          <Dialog.Title className="sr-only">Search and commands</Dialog.Title>
          <div className="flex h-14 items-center gap-3 border-b border-line-subtle px-4">
            <Search size={18} strokeWidth={1.75} className="text-fg-3" />
            <input
              aria-label="Search notes, tasks, and commands"
              role="combobox"
              aria-expanded="true"
              aria-controls="palette-results"
              aria-activedescendant={rows.length ? `palette-row-${activeIndex}` : undefined}
              autoFocus
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setIndex(0);
              }}
              placeholder="Search notes, tasks, and commands…"
              className="min-w-0 flex-1 bg-transparent text-body-lg outline-none"
            />
            <Kbd>esc</Kbd>
          </div>
          <div id="palette-results" role="listbox" className="max-h-[55vh] overflow-auto p-2">
            {results.isError && (
              <p role="alert" className="p-3 text-small text-danger-fg">
                Search is unavailable. Commands still work.
              </p>
            )}
            {groups.map((group) => {
              const start = offset;
              offset += group.rows.length;
              return group.rows.length ? (
                <div key={group.title} role="group" aria-label={group.title}>
                  <h2 className="px-3 py-2 font-mono text-mono-label text-fg-3">{group.title}</h2>
                  {group.rows.map((row, i) => (
                    <button
                      key={row.id}
                      id={`palette-row-${start + i}`}
                      role="option"
                      aria-selected={activeIndex === start + i}
                      className={`flex h-11 w-full items-center gap-3 rounded-md px-3 text-left ${activeIndex === start + i ? 'bg-subtle' : 'hover:bg-hover'}`}
                      onMouseMove={() => setIndex(start + i)}
                      onClick={() => choose(row.id)}
                    >
                      <span className="flex w-5 shrink-0 justify-center">{row.lead}</span>
                      <span className="min-w-0 flex-1 truncate text-label">
                        {row.label}
                        {row.secondary && <span className="ml-2 text-small text-fg-3">{row.secondary}</span>}
                      </span>
                      {row.shortcut}
                    </button>
                  ))}
                </div>
              ) : null;
            })}
            {!rows.length && <p className="p-4 text-body text-fg-3">No results</p>}
          </div>
          <footer className="flex h-9 items-center border-t border-line-subtle px-4 text-caption text-fg-4">
            <span className="flex items-center gap-1.5">
              <Kbd>↑</Kbd>
              <Kbd>↓</Kbd> navigate
              <span className="mx-1">·</span>
              <Kbd>↵</Kbd> open
              <span className="mx-1">·</span>
              <Kbd>esc</Kbd> close
            </span>
          </footer>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
