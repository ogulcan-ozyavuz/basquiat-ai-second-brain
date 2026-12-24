import { useEffect, useRef, useState } from 'react';
import { useRepoQuery, useRepos } from '../../data/query';
import type { NoteFilter, NoteSource } from '../../data/types';
import { Button, Chip, toast } from '../../design';
import { todayIso } from '../../lib/dates';
import './notes.css';
export function useNoteFilters(scope: string) {
  const repos = useRepos();
  const key = `ui.notes.filters.${scope}`;
  const saved = useRepoQuery(['note-filters', scope], ['settings'], (r) => r.settings.get<NoteFilter>(key, {}));
  const [local, setLocal] = useState<NoteFilter | null>(null);
  const sequence = useRef(Promise.resolve());
  useEffect(() => {
    setLocal(null);
  }, [scope]);
  function setFilter(filter: NoteFilter) {
    setLocal(filter);
    sequence.current = sequence.current
      .then(() => repos.settings.set(key, filter))
      .catch((error) => {
        toast({ message: `Couldn't save filters: ${String(error)}`, tone: 'warning' });
      });
  }
  return { filter: local ?? saved.data ?? {}, setFilter, ready: saved.isSuccess || local !== null, error: saved.error };
}
export function NoteFilters({ filter, onChange }: { filter: NoteFilter; onChange: (filter: NoteFilter) => void }) {
  const categories = useRepoQuery(['categories'], ['categories', 'notes'], (r) => r.categories.list());
  const projects = useRepoQuery(['projects'], ['projects', 'notes'], (r) => r.projects.list());
  const people = useRepoQuery(['people'], ['people', 'notes', 'tasks', 'note_people'], (r) => r.people.list());
  function change(key: keyof NoteFilter, value: unknown) {
    const next = { ...filter, [key]: value };
    if (value === undefined) delete next[key];
    onChange(next);
  }
  const date = (value: number | undefined) => (value === undefined ? '' : todayIso(new Date(value)));
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        <select
          className="notes-select ds-control"
          aria-label="Category filter"
          value={filter.categoryId === null ? 'none' : (filter.categoryId ?? '')}
          onChange={(e) => change('categoryId', e.target.value === 'none' ? null : e.target.value || undefined)}
        >
          <option value="">All categories</option>
          <option value="none">Uncategorized</option>
          {categories.data?.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
        <select
          className="notes-select ds-control"
          aria-label="Project filter"
          value={filter.projectId ?? ''}
          onChange={(e) => change('projectId', e.target.value || undefined)}
        >
          <option value="">All projects</option>
          {projects.data?.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
        <select
          className="notes-select ds-control"
          aria-label="Person filter"
          value={filter.personId ?? ''}
          onChange={(e) => change('personId', e.target.value || undefined)}
        >
          <option value="">All people</option>
          {people.data?.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
        <select
          className="notes-select ds-control"
          aria-label="Source filter"
          value={filter.source ?? ''}
          onChange={(e) => change('source', (e.target.value || undefined) as NoteSource | undefined)}
        >
          <option value="">All sources</option>
          <option value="capture">Quick capture</option>
          <option value="editor">Editor</option>
          <option value="ai">AI</option>
          <option value="import">Import</option>
        </select>
        <label className="flex items-center gap-1 text-small text-fg-3">
          From
          <input
            type="date"
            aria-label="From date"
            className="notes-select ds-control"
            value={date(filter.from)}
            onChange={(e) =>
              change('from', e.target.value ? new Date(`${e.target.value}T00:00:00`).getTime() : undefined)
            }
          />
        </label>
        <label className="flex items-center gap-1 text-small text-fg-3">
          To
          <input
            type="date"
            aria-label="To date"
            className="notes-select ds-control"
            value={date(filter.to)}
            onChange={(e) =>
              change('to', e.target.value ? new Date(`${e.target.value}T23:59:59.999`).getTime() : undefined)
            }
          />
        </label>
      </div>
      <div className="flex flex-wrap gap-2">
        {Object.entries(filter)
          .filter(([key]) => key !== 'sort')
          .map(([key, value]) => {
            const label =
              key === 'categoryId'
                ? (categories.data?.find((c) => c.id === value)?.name ?? 'Uncategorized')
                : key === 'projectId'
                  ? projects.data?.find((p) => p.id === value)?.name
                  : key === 'personId'
                    ? people.data?.find((p) => p.id === value)?.name
                    : key === 'from' || key === 'to'
                      ? `${key}: ${date(value as number)}`
                      : String(value);
            return (
              <Chip
                key={key}
                variant="filter"
                onRemove={() => change(key as keyof NoteFilter, undefined)}
                removeLabel={`Remove ${key} filter`}
              >
                {label}
              </Chip>
            );
          })}
        {Object.keys(filter).some((k) => k !== 'sort') && (
          <Button variant="ghost" size="sm" onClick={() => onChange(filter.sort ? { sort: filter.sort } : {})}>
            Clear
          </Button>
        )}
      </div>
    </div>
  );
}
