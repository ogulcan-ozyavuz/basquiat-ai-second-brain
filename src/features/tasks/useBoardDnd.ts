import { useState } from 'react';
import {
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type Announcements,
  type DragEndEvent,
  type KeyboardCoordinateGetter,
} from '@dnd-kit/core';
import type { Repos } from '../../data/repos/types';
import { TASK_STATUSES, type TaskCard, type TaskStatus } from '../../data/types';
import { toast } from '../../design';
export const statusLabels: Record<TaskStatus, string> = {
  todo: 'To do',
  in_progress: 'In progress',
  blocked: 'Blocked',
  done: 'Done',
};
export type Grouping = 'status' | 'person';
export function moveAnnouncement(label: string, index: number, count: number) {
  return `Moved to ${label}, position ${index + 1} of ${count}`;
}
export async function persistBoardDrop(
  repos: Repos,
  cards: TaskCard[],
  activeId: string,
  overId: string,
  grouping: Grouping,
) {
  const active = cards.find((t) => t.id === activeId);
  if (!active || activeId === overId) return;
  const target = cards.find((t) => t.id === overId);
  if (grouping === 'person') {
    const personId = target?.assigneeId ?? overId.replace(/^column:/, '');
    if (personId !== active.assigneeId) await repos.tasks.update(active.id, { assigneeId: personId });
    return;
  }
  const status = target?.status ?? (overId.replace(/^column:/, '') as TaskStatus);
  if (!TASK_STATUSES.includes(status)) return;
  // Fractional positions are scoped by assignee, even on the combined team board.
  const destination = cards.filter(
    (t) => t.status === status && t.assigneeId === active.assigneeId && t.id !== activeId,
  );
  let index = target ? destination.findIndex((t) => t.id === target.id) : destination.length;
  if (index < 0) index = destination.length;
  const oldIndex = cards
    .filter((t) => t.status === status && t.assigneeId === active.assigneeId)
    .findIndex((t) => t.id === activeId);
  if (target && oldIndex >= 0 && oldIndex <= index) index += 1;
  await repos.tasks.move(activeId, {
    status,
    beforeId: destination[index]?.id ?? null,
    afterId: destination[index - 1]?.id ?? null,
  });
}
/** Same index rules as persistBoardDrop, so what is announced is where the card actually lands (DESIGN §12). */
export function dropAnnouncement(
  cards: TaskCard[],
  grouping: Grouping,
  labels: Record<string, string>,
  activeId: string,
  overId: string,
) {
  const groupOf = (t: TaskCard) => (grouping === 'status' ? t.status : t.assigneeId!);
  const target = cards.find((t) => t.id === overId);
  const group = target ? groupOf(target) : overId.replace(/^column:/, '');
  const column = cards.filter((t) => groupOf(t) === group);
  const others = column.filter((t) => t.id !== activeId);
  let index: number;
  if (!target) index = others.length;
  else if (target.id === activeId) index = column.findIndex((t) => t.id === activeId);
  else {
    index = others.findIndex((t) => t.id === target.id);
    const oldIndex = column.findIndex((t) => t.id === activeId);
    if (oldIndex >= 0 && oldIndex <= index) index += 1;
  }
  return moveAnnouncement(labels[group] ?? group, index, others.length + 1);
}
/** Column-aware coordinates avoid rotated overlays treating same-column cards as horizontal targets. */
export function boardKeyboardCoordinates(
  cards: TaskCard[],
  grouping: Grouping,
  groups: string[],
): KeyboardCoordinateGetter {
  return (event, { context }) => {
    if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.code)) return;
    event.preventDefault();
    const id = String(context.over?.id ?? context.active?.id ?? '');
    const task = cards.find((t) => t.id === id);
    const group = task ? (grouping === 'status' ? task.status : task.assigneeId!) : id.replace(/^column:/, '');
    if (event.code === 'ArrowLeft' || event.code === 'ArrowRight') {
      const destination = groups[groups.indexOf(group) + (event.code === 'ArrowRight' ? 1 : -1)];
      if (!destination) return;
      const rect = context.droppableRects.get(`column:${destination}`);
      if (rect) return { x: rect.left + 8, y: rect.top + 96 };
      return;
    }
    const items = cards
      .filter((t) => (grouping === 'status' ? t.status : t.assigneeId) === group)
      .filter((t) => context.droppableRects.has(t.id))
      .sort((a, b) => context.droppableRects.get(a.id)!.top - context.droppableRects.get(b.id)!.top);
    const next = items[items.findIndex((t) => t.id === id) + (event.code === 'ArrowDown' ? 1 : -1)];
    const rect = next && context.droppableRects.get(next.id);
    if (rect) return { x: rect.left, y: rect.top };
  };
}
export function useBoardDnd(repos: Repos, cards: TaskCard[], grouping: Grouping, labels: Record<string, string>) {
  const [activeId, setActiveId] = useState<string | null>(null);
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: boardKeyboardCoordinates(cards, grouping, Object.keys(labels)) }),
  );
  const describe: Announcements['onDragOver'] = ({ active, over }) =>
    over ? dropAnnouncement(cards, grouping, labels, String(active.id), String(over.id)) : 'Outside a column';
  const announcements: Announcements = {
    onDragStart: ({ active }) =>
      `Picked up ${cards.find((t) => t.id === active.id)?.title ?? 'task'}. Use arrow keys to move, Space to drop, Escape to cancel.`,
    onDragOver: describe,
    onDragEnd: (event) => describe(event),
    onDragCancel: () => 'Move cancelled',
  };
  async function onDragEnd(event: DragEndEvent) {
    setActiveId(null);
    if (!event.over) return;
    try {
      await persistBoardDrop(repos, cards, String(event.active.id), String(event.over.id), grouping);
    } catch (error) {
      toast({ message: error instanceof Error ? error.message : 'Could not move task', tone: 'warning' });
    }
  }
  return {
    sensors,
    announcements,
    activeId,
    onDragStart: ({ active }: { active: { id: string | number } }) => setActiveId(String(active.id)),
    onDragCancel: () => setActiveId(null),
    onDragEnd,
  };
}
