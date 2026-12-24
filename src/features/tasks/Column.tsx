import { useState, type ReactNode } from 'react';
import { useDroppable } from '@dnd-kit/core';
import { SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { Plus, Ellipsis } from 'lucide-react';
import type { TaskCard as TaskCardData, TaskStatus } from '../../data/types';
import { Badge, Menu, StatusDot, cn } from '../../design';
import { QuickAddTask } from './QuickAddTask';
import { TaskCard } from './TaskCard';
export function Column({
  id,
  label,
  cards,
  status,
  personId,
  header,
  team,
  today,
  onOpen,
  olderCount = 0,
  onShowOlder,
  list = false,
  primary = false,
}: {
  id: string;
  label: string;
  cards: TaskCardData[];
  status?: TaskStatus;
  personId?: string;
  header?: ReactNode;
  team: boolean;
  today: string;
  onOpen(id: string): void;
  olderCount?: number;
  onShowOlder?(): void;
  list?: boolean;
  primary?: boolean;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: `column:${id}` });
  const [showDone, setShowDone] = useState(false);
  const [addRequest, setAddRequest] = useState(0);
  const doneCount = personId ? cards.filter((t) => t.status === 'done').length : 0;
  const visible = personId && !showDone ? cards.filter((t) => t.status !== 'done') : cards;
  return (
    <section
      aria-label={label}
      ref={setNodeRef}
      className={cn(
        'flex min-h-0 shrink-0 flex-col rounded-xl bg-subtle p-2',
        list ? 'w-full' : 'w-75',
        isOver && 'outline-2 outline-dashed outline-ink',
      )}
    >
      {header ?? (
        <header className="flex h-11 shrink-0 items-center gap-2 px-2">
          {status && <StatusDot status={status} />}
          <h2 className="font-mono text-mono-label text-fg-2">{label}</h2>
          <Badge variant="subtle">{cards.length}</Badge>
          <div className="ml-auto flex">
            <button
              type="button"
              aria-label={`Add task to ${label}`}
              onClick={() => setAddRequest((n) => n + 1)}
              className="ds-control flex size-7 items-center justify-center rounded-pill text-fg-3 hover:bg-hover"
            >
              <Plus size={14} strokeWidth={1.75} />
            </button>
            <Menu
              trigger={
                <button
                  type="button"
                  aria-label={`${label} options`}
                  className="ds-control flex size-7 items-center justify-center rounded-pill text-fg-3 hover:bg-hover"
                >
                  <Ellipsis size={14} strokeWidth={1.75} />
                </button>
              }
              items={[
                { value: 'add', label: 'Add task', onSelect: () => setAddRequest((n) => n + 1) },
                ...(onShowOlder && olderCount
                  ? [{ value: 'older', label: `Show ${olderCount} older`, onSelect: onShowOlder }]
                  : []),
              ]}
            />
          </div>
        </header>
      )}
      <QuickAddTask
        status={status}
        assigneeId={personId}
        team={team}
        primary={primary || status === 'todo'}
        openRequest={addRequest}
      />
      <div className={cn('mt-2 min-h-0 flex-1 space-y-2', !list && 'overflow-y-auto')}>
        <SortableContext items={visible.map((t) => t.id)} strategy={verticalListSortingStrategy}>
          {visible.map((task) => (
            <TaskCard
              key={task.id}
              task={task}
              team={team}
              byPerson={!!personId}
              today={today}
              onOpen={() => onOpen(task.id)}
            />
          ))}
        </SortableContext>
        {!visible.length && (
          <div className="flex h-30 items-center justify-center rounded-lg border-[1.5px] border-dashed border-gray-250 text-small text-fg-4">
            Drop tasks here
          </div>
        )}
        {doneCount > 0 && (
          <button
            className="ds-control w-full rounded-lg p-2 text-small text-fg-3"
            onClick={() => setShowDone(!showDone)}
          >
            {showDone ? 'Hide completed' : `Show ${doneCount} completed`}
          </button>
        )}
        {olderCount > 0 && onShowOlder && (
          <button className="ds-control w-full rounded-lg p-2 text-small text-fg-3" onClick={onShowOlder}>
            Show {olderCount} older
          </button>
        )}
      </div>
    </section>
  );
}
