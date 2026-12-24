import { useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router';
import { Filter } from 'lucide-react';
import { useRepoQuery, useRepos } from '../../data/query';
import type { NoteFilter } from '../../data/types';
import { Button, EmptyState, IconButton, IdentityBar, ObsidianButton, Segmented, toast } from '../../design';
import { NoteFilters, useNoteFilters } from './NoteFilters';
import { Timeline } from './Timeline';
export function NotesTimelinePage({
  scope = 'all',
  title = 'All notes',
  baseFilter = {},
  header,
  children,
  personDistribution = false,
  empty,
}: {
  scope?: string;
  title?: string;
  baseFilter?: NoteFilter;
  header?: ReactNode;
  children?: ReactNode;
  personDistribution?: boolean;
  /** Replaces the "Nothing captured yet" state when the unfiltered list is empty. */
  empty?: ReactNode;
}) {
  const repos = useRepos();
  const navigate = useNavigate();
  const state = useNoteFilters(scope);
  const [filtersOpen, showFilters] = useState(false);
  const filter = { ...state.filter, ...baseFilter };
  // Load the timeline in pages (AC9.1: first paint ≤ 300ms at 10k notes); the list grows as the user scrolls.
  const [limit, setLimit] = useState(PAGE_SIZE);
  const notes = useRepoQuery(
    ['notes-timeline', filter, limit],
    ['notes', 'note_people', 'people'],
    async (r) => {
      const [count, rows] = await Promise.all([r.notes.count(filter), r.notes.list(filter, { offset: 0, limit })]);
      return { count, notes: rows };
    },
    { enabled: state.ready, placeholderData: (previous) => previous },
  );
  const filtered = Object.keys(filter).some((k) => k !== 'sort' && !(k in baseFilter));
  const categories = useRepoQuery(['categories'], ['categories', 'notes'], (r) => r.categories.list());
  const projects = useRepoQuery(['projects', 'all'], ['projects', 'notes'], (r) => r.projects.list({ status: 'all' }));
  const distribution = useRepoQuery(
    ['notes-distribution', filter, personDistribution],
    ['notes', 'categories', 'people', 'note_people'],
    async (r) => {
      if (personDistribution) {
        const [counts, people] = await Promise.all([r.notes.personDistribution(filter), r.people.list()]);
        return counts.map((c) => {
          const person = people.find((p) => p.id === c.personId);
          return {
            key: c.personId,
            label: person?.name ?? 'Unknown person',
            color: person?.color ?? ('violet' as const),
            value: c.count,
          };
        });
      }
      const [counts, categories] = await Promise.all([
        r.notes.categoryDistribution(filter),
        r.categories.list({ includeArchived: true }),
      ]);
      return counts.map((c) => {
        const category = categories.find((p) => p.id === c.categoryId);
        return {
          key: c.categoryId ?? 'none',
          label: category?.name ?? 'Uncategorized',
          color: category?.color ?? ('violet' as const),
          value: c.count,
        };
      });
    },
    { enabled: state.ready },
  );
  async function create() {
    try {
      const note = await repos.notes.create({
        title: '',
        bodyMd: '',
        source: 'editor',
        enqueueClassify: false,
        categoryId: baseFilter.categoryId,
        projectId: baseFilter.projectId,
      });
      navigate(`/note/${note.id}`);
    } catch (error) {
      toast({ message: String(error), tone: 'warning' });
    }
  }
  return (
    <section className="flex h-full min-h-0 flex-col">
      <div className="shrink-0 space-y-3 px-8 pt-7 pb-4">
        {header}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-baseline gap-3">
            {!header && <h1 className="text-title-lg">{title}</h1>}
            <span className="font-mono text-mono-num text-fg-3">
              {notes.data?.count ?? 0} {header ? 'notes' : ''}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <Segmented
              label="Sort notes"
              value={filter.sort ?? 'newest'}
              onValueChange={(sort) => state.setFilter({ ...state.filter, sort: sort as 'newest' | 'oldest' })}
              items={[
                { value: 'newest', label: 'Newest' },
                { value: 'oldest', label: 'Oldest' },
              ]}
            />
            <IconButton label="Filter notes" aria-expanded={filtersOpen} onClick={() => showFilters(!filtersOpen)}>
              <Filter size={16} strokeWidth={1.75} />
            </IconButton>
          </div>
        </div>
        <IdentityBar
          segments={distribution.data ?? []}
          onSegmentClick={(key) =>
            state.setFilter({
              ...state.filter,
              ...(personDistribution ? { personId: key } : { categoryId: key === 'none' ? null : key }),
            })
          }
        />
        {(filtersOpen || Object.keys(state.filter).some((k) => k !== 'sort')) && (
          <NoteFilters filter={state.filter} onChange={state.setFilter} />
        )}
        {children}
      </div>
      {notes.error || state.error ? (
        <EmptyState title="Couldn't load notes" action={<Button onClick={() => void notes.refetch()}>Retry</Button>} />
      ) : notes.isPending ? (
        <p role="status" className="px-8 text-body text-fg-3">
          Loading notes…
        </p>
      ) : notes.data.notes.length ? (
        <Timeline
          notes={notes.data.notes}
          categories={categories.data ?? []}
          projects={projects.data ?? []}
          onEndReached={
            notes.data.notes.length < notes.data.count ? () => setLimit((current) => current + PAGE_SIZE) : undefined
          }
        />
      ) : filtered ? (
        <EmptyState
          compact
          title="Nothing matches these filters"
          action={<Button onClick={() => state.setFilter({ sort: state.filter.sort })}>Clear filters</Button>}
        />
      ) : (
        (empty ?? (
          <EmptyState
            title="Nothing captured yet"
            action={<ObsidianButton onClick={() => void create()}>New note</ObsidianButton>}
          >
            Press ⌃⌥N anywhere on your Mac to write or dictate a note. Basquiat files it for you.
          </EmptyState>
        ))
      )}
    </section>
  );
}

const PAGE_SIZE = 200;
