import { DndContext, DragOverlay, closestCorners, rectIntersection } from '@dnd-kit/core';
import { useReducedMotion } from 'motion/react';
import { useNavigate } from 'react-router';
import { useRepos } from '../../data/query';
import { Button, EmptyState } from '../../design';
import { TASK_STATUSES, type Person, type TaskCard as TaskCardData, type TeamStat } from '../../data/types';
import { Column } from './Column';
import { TaskCard } from './TaskCard';
import { statusLabels, useBoardDnd, type Grouping } from './useBoardDnd';
import { PersonColumnHeader } from '../team/PersonColumnHeader';
export function Board({
  cards,
  today,
  team = false,
  grouping = 'status',
  people = [],
  stats = [],
  onOpen,
  olderCount = 0,
  onShowOlder,
  list = false,
}: {
  cards: TaskCardData[];
  today: string;
  team?: boolean;
  grouping?: Grouping;
  people?: Person[];
  stats?: TeamStat[];
  onOpen(id: string): void;
  olderCount?: number;
  onShowOlder?(): void;
  list?: boolean;
}) {
  const repos = useRepos();
  const navigate = useNavigate();
  const labels = grouping === 'status' ? statusLabels : Object.fromEntries(people.map((p) => [p.id, p.name]));
  const dnd = useBoardDnd(repos, cards, grouping, labels);
  const reducedMotion = useReducedMotion();
  const active = cards.find((t) => t.id === dnd.activeId);
  const rank = { in_progress: 0, blocked: 1, todo: 2, done: 3 };
  return (
    <DndContext
      sensors={dnd.sensors}
      collisionDetection={(args) => {
        const intersections = rectIntersection(args);
        return intersections.length ? intersections : closestCorners(args);
      }}
      accessibility={{ announcements: dnd.announcements }}
      onDragStart={dnd.onDragStart}
      onDragEnd={dnd.onDragEnd}
      onDragCancel={dnd.onDragCancel}
    >
      <div
        className={
          list
            ? 'task-list flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-6 pb-6'
            : 'flex min-h-0 flex-1 items-stretch gap-3 overflow-x-auto px-6 pb-6'
        }
      >
        {grouping === 'status'
          ? TASK_STATUSES.map((status) => (
              <Column
                key={status}
                id={status}
                label={statusLabels[status]}
                status={status}
                cards={cards.filter((t) => t.status === status)}
                team={team}
                today={today}
                onOpen={onOpen}
                olderCount={status === 'done' ? olderCount : 0}
                onShowOlder={onShowOlder}
                list={list}
              />
            ))
          : people.map((person, index) => (
              <Column
                key={person.id}
                id={person.id}
                label={person.name}
                personId={person.id}
                primary={index === 0}
                cards={cards
                  .filter((t) => t.assigneeId === person.id)
                  .sort(
                    (a, b) =>
                      rank[a.status] - rank[b.status] ||
                      (a.dueDate ?? '9999').localeCompare(b.dueDate ?? '9999') ||
                      a.position.localeCompare(b.position),
                  )}
                header={<PersonColumnHeader person={person} stats={stats.find((s) => s.personId === person.id)} />}
                team
                today={today}
                onOpen={onOpen}
              />
            ))}
        {grouping === 'person' && !people.length && (
          <div className="flex flex-1 justify-center p-6">
            <EmptyState
              title="Add your team"
              action={
                <Button variant="secondary" size="sm" onClick={() => navigate('?settings=team')}>
                  Add person
                </Button>
              }
            >
              Mention someone with @ in a task and it lands on their column here.
            </EmptyState>
          </div>
        )}
      </div>
      <DragOverlay dropAnimation={reducedMotion ? null : undefined}>
        {active && (
          <div aria-hidden inert>
            <TaskCard
              task={active}
              today={today}
              team={team}
              byPerson={grouping === 'person'}
              onOpen={() => {}}
              overlay
            />
          </div>
        )}
      </DragOverlay>
    </DndContext>
  );
}
