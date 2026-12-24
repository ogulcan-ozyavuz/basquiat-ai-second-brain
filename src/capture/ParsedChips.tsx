import { CalendarDays, Flag, UserRound, X, Folder } from 'lucide-react';
import type { ParsedTask, TaskTokenKind } from '../lib/parseTask';
import { formatShortDate } from '../lib/dates';

export function ParsedChips({
  parsed,
  person,
  project,
  onRemove,
}: {
  parsed: ParsedTask;
  person?: string;
  project?: string;
  onRemove(kind: TaskTokenKind): void;
}) {
  const chips = [
    { kind: 'assignee' as const, label: person ?? (parsed.assignee?.kind === 'me' ? 'Me' : null), Icon: UserRound },
    {
      kind: 'due' as const,
      label: parsed.dueDate ? formatShortDate(parsed.dueDate, Date.now()) : null,
      Icon: CalendarDays,
    },
    {
      kind: 'priority' as const,
      label: parsed.priority === 'normal' ? null : parsed.priority[0].toUpperCase() + parsed.priority.slice(1),
      Icon: Flag,
    },
    { kind: 'project' as const, label: project, Icon: Folder },
  ];
  return (
    <div className="flex min-h-8 flex-wrap gap-2" aria-label="Parsed task details">
      {chips
        .filter((chip) => chip.label)
        .map(({ kind, label, Icon }) => (
          <span
            key={kind}
            className="inline-flex items-center gap-1.5 rounded-pill border border-glass-edge bg-white/60 py-1 pl-2 pr-1 text-caption text-fg-2"
          >
            <Icon size={14} strokeWidth={1.75} />
            {label}
            <button
              type="button"
              aria-label={`Remove ${kind}`}
              onClick={() => onRemove(kind)}
              className="rounded-pill p-0.5 hover:bg-glass-track"
            >
              <X size={12} strokeWidth={1.75} />
            </button>
          </span>
        ))}
    </div>
  );
}
