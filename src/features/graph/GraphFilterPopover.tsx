import { Chip, Switch, Segmented } from '../../design';
import type { GraphNodeKind } from '../../data/types';
import type { GraphFilters } from './filters';
import { useRepoQuery } from '../../data/query';
const kinds: [GraphNodeKind, string][] = [
  ['note', 'Notes'],
  ['project', 'Projects'],
  ['person', 'People'],
  ['category', 'Categories'],
  ['topic', 'Topics'],
];
export function GraphFilterPopover({
  filters,
  onChange,
  local,
}: {
  filters: GraphFilters;
  onChange: (filters: GraphFilters) => void;
  local: boolean;
}) {
  const categories = useRepoQuery(['graph-categories'], ['categories'], (r) => r.categories.list());
  return (
    <div className="space-y-5 p-4">
      <h2 className="font-mono text-mono-label text-fg-3">Show</h2>
      <div className="flex flex-col gap-3">
        {kinds.map(([kind, label]) => (
          <Switch
            key={kind}
            label={label}
            checked={filters.kinds.includes(kind)}
            onCheckedChange={(checked) =>
              onChange({
                ...filters,
                kinds: checked ? [...filters.kinds, kind] : filters.kinds.filter((k) => k !== kind),
              })
            }
          />
        ))}
      </div>
      <h2 className="font-mono text-mono-label text-fg-3">Categories</h2>
      <div className="flex flex-wrap gap-2">
        {categories.data?.map((c) => (
          <Chip
            key={c.id}
            variant="filter"
            color={c.color}
            selected={filters.categoryIds.includes(c.id)}
            aria-pressed={filters.categoryIds.includes(c.id)}
            onClick={() =>
              onChange({
                ...filters,
                categoryIds: filters.categoryIds.includes(c.id)
                  ? filters.categoryIds.filter((id) => id !== c.id)
                  : [...filters.categoryIds, c.id],
              })
            }
          >
            {c.name}
          </Chip>
        ))}
      </div>
      <h2 className="font-mono text-mono-label text-fg-3">Time</h2>
      <Segmented
        label="Time window"
        value={String(filters.days)}
        onValueChange={(value) => onChange({ ...filters, days: Number(value) })}
        items={[7, 30, 90, 0].map((d) => ({ value: String(d), label: d ? `${d}d` : 'All' }))}
      />
      {local && (
        <>
          <h2 className="font-mono text-mono-label text-fg-3">Depth</h2>
          <Segmented
            label="Graph depth"
            value={String(filters.depth)}
            onValueChange={(value) => onChange({ ...filters, depth: Number(value) })}
            items={[1, 2, 3].map((d) => ({ value: String(d), label: String(d) }))}
          />
        </>
      )}
    </div>
  );
}
