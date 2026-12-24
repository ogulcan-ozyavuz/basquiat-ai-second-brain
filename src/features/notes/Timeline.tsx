import { useEffect, useMemo, useRef, useState } from 'react';
import { useVirtualizer } from '@tanstack/react-virtual';
import { useNavigate } from 'react-router';
import type { Category, NoteListItem, Project } from '../../data/types';
import { useRepos } from '../../data/query';
import { toast } from '../../design';
import { formatDayGroup } from '../../lib/dates';
import { DayGroupHeader } from './DayGroupHeader';
import { NoteRow } from './NoteRow';
import './notes.css';
export function groupTimeline(notes: NoteListItem[], now: number) {
  const groups = new Map<string, NoteListItem[]>();
  const pinned = notes.filter((note) => note.pinned);
  if (pinned.length) groups.set('Pinned', pinned);
  for (const note of notes) {
    if (note.pinned) continue;
    const key = formatDayGroup(note.createdAt, now);
    const group = groups.get(key);
    if (group) group.push(note);
    else groups.set(key, [note]);
  }
  return Array.from(groups, ([label, items]) => ({ label, notes: items }));
}
type TimelineEntry =
  { kind: 'header'; key: string; label: string; count: number } | { kind: 'note'; key: string; note: NoteListItem };
export function Timeline({
  notes,
  categories,
  projects,
  onEndReached,
}: {
  notes: NoteListItem[];
  categories: Category[];
  projects: Project[];
  /** Called when the user scrolls near the end of the loaded rows (load the next page). */
  onEndReached?: () => void;
}) {
  const scroll = useRef<HTMLDivElement>(null);
  const [selected, select] = useState<string | null>(null);
  const navigate = useNavigate();
  const repos = useRepos();
  const entries = useMemo<TimelineEntry[]>(
    () =>
      groupTimeline(notes, Date.now()).flatMap((group) => [
        { kind: 'header' as const, key: `group:${group.label}`, label: group.label, count: group.notes.length },
        ...group.notes.map((note) => ({ kind: 'note' as const, key: note.id, note })),
      ]),
    [notes],
  );
  const categoryMap = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);
  const projectMap = useMemo(() => new Map(projects.map((p) => [p.id, p])), [projects]);
  const virtual = useVirtualizer({
    count: entries.length,
    getScrollElement: () => scroll.current,
    estimateSize: (index) => (entries[index]?.kind === 'header' ? 36 : 112),
    getItemKey: (index) => entries[index]!.key,
    overscan: 5,
    initialRect: { width: 600, height: 600 },
  });
  const visible = virtual.getVirtualItems();
  const lastVisible = visible.at(-1)?.index ?? 0;
  useEffect(() => {
    if (onEndReached && lastVisible >= entries.length - 20) onEndReached();
  }, [lastVisible, entries.length, onEndReached]);
  const first = visible.find((v) => entries[v.index]?.kind === 'note');
  const activeHeader = first ? entries.slice(0, first.index + 1).findLast((entry) => entry.kind === 'header') : null;
  return (
    <div
      ref={scroll}
      tabIndex={0}
      role="region"
      aria-label="Notes timeline"
      className="ds-control relative min-h-0 flex-1 overflow-auto rounded-md px-4"
      onKeyDown={(event) => {
        if (event.target instanceof HTMLElement && event.target.closest('button,input,select,textarea')) return;
        const ordered = entries.filter(
          (entry): entry is Extract<TimelineEntry, { kind: 'note' }> => entry.kind === 'note',
        );
        const current = ordered.findIndex((entry) => entry.note.id === selected);
        if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
          event.preventDefault();
          const next =
            ordered[Math.max(0, Math.min(ordered.length - 1, current + (event.key === 'ArrowDown' ? 1 : -1)))];
          if (next) {
            select(next.note.id);
            virtual.scrollToIndex(entries.indexOf(next), { align: 'auto' });
          }
        } else if (event.key === 'Enter' && selected) {
          event.preventDefault();
          navigate(`/note/${selected}`);
        } else if (event.key === 'Backspace' && selected) {
          event.preventDefault();
          const id = selected;
          void repos.notes
            .trash(id)
            .then(() => {
              select(null);
              toast({
                message: 'Note moved to trash',
                action: {
                  label: 'Undo',
                  onAction: () => {
                    void repos.notes.restore(id).catch((error) => toast({ message: String(error), tone: 'warning' }));
                  },
                },
              });
            })
            .catch((error) => toast({ message: String(error), tone: 'warning' }));
        }
      }}
    >
      {activeHeader?.kind === 'header' && (
        <div className="sticky top-0 z-20 -mb-9">
          <DayGroupHeader label={activeHeader.label} count={activeHeader.count} />
        </div>
      )}
      <div style={{ height: virtual.getTotalSize(), position: 'relative', width: '100%' }}>
        {visible.map((item) => {
          const entry = entries[item.index]!;
          return (
            <div
              key={item.key}
              data-index={item.index}
              ref={virtual.measureElement}
              style={{ position: 'absolute', top: 0, left: 0, width: '100%', transform: `translateY(${item.start}px)` }}
            >
              {entry.kind === 'header' ? (
                <DayGroupHeader label={entry.label} count={entry.count} />
              ) : (
                <NoteRow
                  note={entry.note}
                  category={categoryMap.get(entry.note.categoryId ?? '')}
                  project={projectMap.get(entry.note.projectId ?? '')}
                  selected={selected === entry.note.id}
                  onSelect={() => select(entry.note.id)}
                />
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
