import type { Person, TeamStat } from '../../data/types';
import { Avatar } from '../../design';
export function PersonColumnHeader({ person, stats }: { person: Person; stats?: TeamStat }) {
  return (
    <header className="mb-2 min-h-18 rounded-lg border border-line bg-surface px-3 py-2.5 shadow-e1">
      <div className="flex items-center gap-2">
        <Avatar name={person.name} color={person.color} size={32} />
        <div className="min-w-0">
          <h2 className="truncate text-title">{person.name}</h2>
          <p className="truncate text-small text-fg-3">{person.role || `@${person.handle}`}</p>
        </div>
      </div>
      <p className="mt-2 font-mono text-caption text-fg-3">
        {stats?.open ?? 0} open · {stats?.blocked ?? 0} blocked ·{' '}
        <span className={stats?.overdue ? 'text-status-blocked-fg' : ''}>{stats?.overdue ?? 0} overdue</span>
      </p>
    </header>
  );
}
