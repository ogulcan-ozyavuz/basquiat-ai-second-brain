import { CalendarClock, ChevronDown, Folder } from 'lucide-react';
import type { ReactElement } from 'react';
import type { BoardFilter } from '../../data/repos/types';
import { useRepoQuery } from '../../data/query';
import { identityVar, Menu, type MenuOption } from '../../design';

const DUE_LABELS: Record<NonNullable<BoardFilter['due']>, string> = {
  overdue: 'Overdue',
  today: 'Today',
  week: 'This week',
};

/** Filter pill (DESIGN §6.4 filter chip): subtle when unset, ink-tinted when a value is chosen. */
function FilterTrigger({
  label,
  active,
  icon,
  text,
}: {
  label: string;
  active: boolean;
  icon: ReactElement;
  text: string;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      className={`ds-control inline-flex h-8 items-center gap-1.5 rounded-pill border px-3 text-small ${
        active ? 'border-ink-700 bg-surface text-fg' : 'border-line bg-surface text-fg-2 hover:bg-hover'
      }`}
    >
      {icon}
      {text}
      <ChevronDown size={14} strokeWidth={1.75} className="text-fg-3" />
    </button>
  );
}

export function TaskFilters({ filter, onChange }: { filter: BoardFilter; onChange(value: BoardFilter): void }) {
  const projects = useRepoQuery(['task-projects'], ['projects', 'notes'], (r) => r.projects.list());
  const project = projects.data?.find((p) => p.id === filter.projectId);
  const projectItems: MenuOption[] = [
    { value: 'all', label: 'All projects', onSelect: () => onChange({ ...filter, projectId: undefined }) },
    ...(projects.data ?? []).map((p) => ({
      value: p.id,
      label: p.name,
      icon: <span className="size-2 rounded-pill" style={{ background: identityVar(p.color) }} />,
      onSelect: () => onChange({ ...filter, projectId: p.id }),
    })),
  ];
  const dueItems: MenuOption[] = [
    { value: 'any', label: 'Any due date', onSelect: () => onChange({ ...filter, due: undefined }) },
    ...(Object.keys(DUE_LABELS) as Array<NonNullable<BoardFilter['due']>>).map((due) => ({
      value: due,
      label: DUE_LABELS[due],
      onSelect: () => onChange({ ...filter, due }),
    })),
  ];
  return (
    <div className="flex gap-2">
      <Menu
        items={projectItems}
        trigger={
          <FilterTrigger
            label="Project filter"
            active={!!project}
            icon={<Folder size={14} strokeWidth={1.75} />}
            text={project?.name ?? 'All projects'}
          />
        }
      />
      <Menu
        items={dueItems}
        trigger={
          <FilterTrigger
            label="Due filter"
            active={!!filter.due}
            icon={<CalendarClock size={14} strokeWidth={1.75} />}
            text={filter.due ? DUE_LABELS[filter.due] : 'Any due date'}
          />
        }
      />
    </div>
  );
}
