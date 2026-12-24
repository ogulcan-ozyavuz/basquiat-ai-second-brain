import { useState } from 'react';
import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { ChevronDown, Clock3, Flag, MessageSquare, MessageSquarePlus, NotebookText } from 'lucide-react';
import { Link } from 'react-router';
import type { TaskCard as TaskCardData, TaskStatus } from '../../data/types';
import { useRepos } from '../../data/query';
import { Avatar, Chip, cn, IconButton, Menu, StatusDot, toast } from '../../design';
import { daysSince, formatDue } from '../../lib/dates';
import { statusLabels } from './useBoardDnd';

/** Clicks on these inside a card act on themselves, not "open the task". */
const INTERACTIVE = 'a,button,input,textarea,select,form,[role="menuitem"]';
export function TaskCard({
  task,
  team,
  byPerson,
  today,
  onOpen,
  overlay = false,
}: {
  task: TaskCardData;
  team?: boolean;
  byPerson?: boolean;
  today: string;
  onOpen(): void;
  overlay?: boolean;
}) {
  const repos = useRepos();
  const sortable = useSortable({ id: overlay ? `overlay:${task.id}` : task.id, disabled: overlay });
  const [log, setLog] = useState(false);
  const [comment, setComment] = useState('');
  const [saving, setSaving] = useState(false);
  const overdue = task.status !== 'done' && !!task.dueDate && task.dueDate < today;
  const age = daysSince(task.lastActivityAt, Date.now());
  const stale = team && (task.status === 'in_progress' || task.status === 'blocked') && age >= 7;
  async function write(action: () => Promise<unknown>) {
    try {
      await action();
    } catch (e) {
      toast({ message: e instanceof Error ? e.message : 'Could not update task', tone: 'warning' });
    }
  }
  return (
    <article
      ref={sortable.setNodeRef}
      // The whole card is the drag handle (DESIGN §6.14, §12): Space picks up; a 6px move starts a mouse drag.
      {...(overlay ? {} : { ...sortable.attributes, ...sortable.listeners })}
      aria-label={task.title}
      aria-roledescription="task card"
      style={{ transform: CSS.Transform.toString(sortable.transform), transition: sortable.transition }}
      onClick={(event) => {
        if (!(event.target as HTMLElement).closest(INTERACTIVE)) onOpen();
      }}
      onKeyDown={(event) => {
        sortable.listeners?.onKeyDown?.(event);
        if (event.key === 'Enter' && event.target === event.currentTarget) onOpen();
      }}
      className={cn(
        'group relative cursor-grab rounded-lg border bg-surface px-3.5 py-3 shadow-e1 transition-colors hover:border-line-strong focus-visible:outline-2 focus-visible:outline-ink',
        overdue && team ? 'border-line border-l-[3px] border-l-id-rose' : 'border-line',
        sortable.isDragging && 'border-dashed border-gray-250 shadow-none [&>*]:invisible',
        overlay && 'rotate-[1.5deg] scale-[1.02] cursor-grabbing shadow-e2',
      )}
    >
      <div className="flex items-start gap-2">
        {task.priority !== 'normal' && (
          <Flag
            aria-label={`${task.priority} priority`}
            size={14}
            strokeWidth={1.75}
            className={cn(
              'mt-1 shrink-0',
              task.priority === 'urgent'
                ? 'text-id-rose'
                : task.priority === 'high'
                  ? 'text-id-tangerine'
                  : 'text-gray-400',
            )}
          />
        )}
        <span
          className={cn(
            'min-w-0 flex-1 text-label line-clamp-2',
            task.status === 'done' && 'text-fg-3 line-through decoration-gray-300',
          )}
        >
          {task.title}
        </span>
        {team && !byPerson && task.assignee && (
          <Avatar name={task.assignee.name} color={task.assignee.color} size={24} />
        )}
      </div>
      <div className={cn('mt-2 flex flex-wrap items-center gap-1.5', task.status === 'done' && 'opacity-70')}>
        {byPerson && (
          <Chip variant="status" status={task.status} className="h-6">
            {statusLabels[task.status]}
          </Chip>
        )}
        {task.dueDate && (
          <Chip variant="due" overdue={overdue} className="h-6">
            {formatDue(task.dueDate, today)}
          </Chip>
        )}
        {task.projectName && (
          <Chip variant="project" color={task.projectColor ?? undefined} className="h-6">
            {task.projectName}
          </Chip>
        )}
        {task.sourceNoteId && task.sourceNoteTitle && (
          <Link
            to={`/note/${task.sourceNoteId}`}
            className="ds-control inline-flex max-w-full items-center gap-1 rounded text-small text-fg-3"
          >
            <NotebookText size={14} strokeWidth={1.75} />
            <span className="truncate">{task.sourceNoteTitle}</span>
          </Link>
        )}
        {stale && (
          <span className="inline-flex h-6 items-center gap-1 rounded-pill bg-id-amber/14 px-2 text-small text-warning-fg">
            <Clock3 size={14} strokeWidth={1.75} />
            Stale {age}d
          </span>
        )}
        {task.updateCount > 0 && (
          <span
            aria-label={`${task.updateCount} updates`}
            className="inline-flex items-center gap-1 text-small text-fg-3"
          >
            <MessageSquare size={14} strokeWidth={1.75} />
            {task.updateCount}
          </span>
        )}
      </div>
      {team && !overlay && (
        // Floating hover actions (F12): absolutely positioned so they never take space in the card.
        <div className="absolute top-2 right-2 hidden items-center gap-1 rounded-pill border border-line bg-surface p-0.5 shadow-e2 group-focus-within:flex group-hover:flex">
          <Menu
            items={(Object.keys(statusLabels) as TaskStatus[]).map((status) => ({
              value: status,
              label: statusLabels[status],
              icon: <StatusDot status={status} />,
              onSelect: () => void write(() => repos.tasks.move(task.id, { status })),
            }))}
            trigger={
              <button
                type="button"
                aria-label={`Status for ${task.title}`}
                className="ds-control inline-flex h-7 items-center gap-1.5 rounded-pill px-2 text-small text-fg-2 hover:bg-hover"
              >
                <StatusDot status={task.status} />
                {statusLabels[task.status]}
                <ChevronDown size={12} strokeWidth={1.75} />
              </button>
            }
          />
          <IconButton label="Log update" size={28} variant="ghost" onClick={() => setLog(!log)}>
            <MessageSquarePlus size={16} strokeWidth={1.75} />
          </IconButton>
        </div>
      )}
      {log && (
        <form
          className="mt-2 space-y-2"
          onSubmit={async (e) => {
            e.preventDefault();
            if (!comment.trim() || saving) return;
            setSaving(true);
            try {
              await repos.taskUpdates.addComment(task.id, comment.trim());
              setComment('');
              setLog(false);
            } catch (error) {
              toast({ message: String(error), tone: 'warning' });
            } finally {
              setSaving(false);
            }
          }}
        >
          <textarea
            autoFocus
            aria-label={`Update for ${task.title}`}
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            className="ds-control w-full rounded-md border border-line p-2 text-small"
          />
          <button disabled={saving || !comment.trim()} className="ds-control rounded bg-subtle px-2 py-1 text-small">
            Post update
          </button>
        </form>
      )}
    </article>
  );
}
