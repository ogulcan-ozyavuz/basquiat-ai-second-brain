import { useEffect, useRef, useState, type ReactElement, type ReactNode } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { CalendarClock, ChevronDown, Flag, NotebookText, X } from 'lucide-react';
import { Link } from 'react-router';
import { useRepoQuery, useRepos } from '../../data/query';
import type { Id, IsoDate, Priority, TaskCard, TaskStatus } from '../../data/types';
import { Avatar, Banner, Button, identityVar, Menu, StatusDot, TextInput, toast, type MenuOption } from '../../design';
import { formatDue, todayIso } from '../../lib/dates';
import { statusLabels } from './useBoardDnd';
import { UpdateThread } from './UpdateThread';
import './tasks.css';

const PRIORITIES: Array<{ value: Priority; label: string; color?: string }> = [
  { value: 'urgent', label: 'Urgent', color: 'var(--color-id-rose)' },
  { value: 'high', label: 'High', color: 'var(--color-id-tangerine)' },
  { value: 'normal', label: 'Normal' },
  { value: 'low', label: 'Low', color: 'var(--color-gray-400)' },
];

function Property({ name, children }: { name: string; children: ReactNode }) {
  return (
    <div className="grid min-h-9 grid-cols-[96px_1fr] items-center gap-3">
      <span className="font-mono text-mono-label text-fg-3">{name}</span>
      <div className="min-w-0">{children}</div>
    </div>
  );
}

/** Chip-like trigger that opens a design Menu (DESIGN §6.14 property rows, §6.16 menus). */
function PropertyMenu({ label, value, items }: { label: string; value: ReactNode; items: MenuOption[] }) {
  const trigger: ReactElement = (
    <button
      type="button"
      aria-label={label}
      className="ds-control inline-flex h-7 max-w-full items-center gap-1.5 rounded-pill bg-subtle px-2.5 text-small font-medium text-fg hover:bg-hover-on-subtle"
    >
      {value}
      <ChevronDown size={14} strokeWidth={1.75} className="shrink-0 text-fg-3" />
    </button>
  );
  return <Menu trigger={trigger} items={items} />;
}

function addDays(iso: IsoDate, days: number): IsoDate {
  const [y, m, d] = iso.split('-').map(Number);
  return todayIso(new Date(y!, m! - 1, d! + days));
}

function TaskFields({ task }: { task: TaskCard }) {
  const repos = useRepos();
  const choices = useRepoQuery(['task-detail-choices'], ['people', 'projects', 'notes', 'tasks'], async (r) => ({
    people: await r.people.list({ teamOnly: true }),
    projects: await r.projects.list({ status: 'all' }),
  }));
  const [error, setError] = useState('');
  const [title, setTitle] = useState(task.title);
  const [body, setBody] = useState(task.bodyMd);
  const [customDue, setCustomDue] = useState(false);
  // Latest text for the close/unmount flush: Escape and outside clicks close the sheet before blur fires.
  const pending = useRef({ title, body, saved: { title: task.title, body: task.bodyMd } });
  pending.current.title = title;
  pending.current.body = body;
  useEffect(
    () => () => {
      const { title: t, body: b, saved } = pending.current;
      const patch = {
        ...(t !== saved.title && t.trim() ? { title: t } : {}),
        ...(b !== saved.body ? { bodyMd: b } : {}),
      };
      if (Object.keys(patch).length)
        void repos.tasks.update(task.id, patch).catch(() => toast({ message: 'Could not save task', tone: 'warning' }));
    },
    [repos, task.id],
  );
  async function save(action: () => Promise<unknown>) {
    setError('');
    try {
      await action();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save task');
    }
  }
  function saveText() {
    const patch = {
      ...(title !== pending.current.saved.title && title.trim() ? { title } : {}),
      ...(body !== pending.current.saved.body ? { bodyMd: body } : {}),
    };
    if (!Object.keys(patch).length) return;
    pending.current.saved = { title, body };
    void save(() => repos.tasks.update(task.id, patch));
  }
  function assign(assigneeId: Id | null) {
    void save(async () => {
      await repos.tasks.update(task.id, { assigneeId });
      // KR4: changing ownership moves the task between boards; say where it went.
      const person = choices.data?.people.find((p) => p.id === assigneeId);
      if ((task.assigneeId === null) !== (assigneeId === null))
        toast({ message: person ? `Moved to ${person.name}'s tasks` : 'Moved to My tasks', tone: 'success' });
    });
  }
  const today = todayIso();
  const assignee = choices.data?.people.find((p) => p.id === task.assigneeId) ?? task.assignee;
  const project = choices.data?.projects.find((p) => p.id === task.projectId);
  const priority = PRIORITIES.find((p) => p.value === task.priority)!;
  return (
    <>
      <input
        aria-label="Task title"
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        onBlur={saveText}
        className="ds-control mb-6 w-full rounded-md bg-transparent text-title-lg"
      />
      {error && (
        <div className="mb-3">
          <Banner tone="danger">{error}</Banner>
        </div>
      )}
      <div className="space-y-2">
        <Property name="Status">
          <PropertyMenu
            label="Status"
            value={
              <>
                <StatusDot status={task.status} />
                {statusLabels[task.status]}
              </>
            }
            items={(Object.keys(statusLabels) as TaskStatus[]).map((status) => ({
              value: status,
              label: statusLabels[status],
              icon: <StatusDot status={status} />,
              onSelect: () => void save(() => repos.tasks.move(task.id, { status })),
            }))}
          />
        </Property>
        <Property name="Assignee">
          <PropertyMenu
            label="Assignee"
            value={
              assignee ? (
                <>
                  <Avatar name={assignee.name} color={assignee.color} size={20} />
                  <span className="truncate">{assignee.name}</span>
                </>
              ) : (
                <>
                  <Avatar name="Me" me size={20} />
                  Me
                </>
              )
            }
            items={[
              { value: 'me', label: 'Me', icon: <Avatar name="Me" me size={20} />, onSelect: () => assign(null) },
              ...(choices.data?.people ?? []).map((person) => ({
                value: person.id,
                label: person.name,
                icon: <Avatar name={person.name} color={person.color} size={20} />,
                onSelect: () => assign(person.id),
              })),
            ]}
          />
        </Property>
        <Property name="Due">
          <div className="flex items-center gap-2">
            <PropertyMenu
              label="Due"
              value={
                <>
                  <CalendarClock size={14} strokeWidth={1.75} />
                  {task.dueDate ? formatDue(task.dueDate, today) : 'No due date'}
                </>
              }
              items={[
                {
                  value: 'today',
                  label: 'Today',
                  onSelect: () => void save(() => repos.tasks.update(task.id, { dueDate: today })),
                },
                {
                  value: 'tomorrow',
                  label: 'Tomorrow',
                  onSelect: () => void save(() => repos.tasks.update(task.id, { dueDate: addDays(today, 1) })),
                },
                {
                  value: 'week',
                  label: 'In a week',
                  onSelect: () => void save(() => repos.tasks.update(task.id, { dueDate: addDays(today, 7) })),
                },
                { value: 'custom', label: 'Pick a date…', onSelect: () => setCustomDue(true) },
                {
                  value: 'none',
                  label: 'No due date',
                  onSelect: () => void save(() => repos.tasks.update(task.id, { dueDate: null })),
                },
              ]}
            />
            {customDue && (
              <TextInput
                aria-label="Due date"
                type="date"
                autoFocus
                defaultValue={task.dueDate ?? ''}
                onBlur={(e) => {
                  setCustomDue(false);
                  if (e.target.value && e.target.value !== task.dueDate)
                    void save(() => repos.tasks.update(task.id, { dueDate: e.target.value }));
                }}
              />
            )}
          </div>
        </Property>
        <Property name="Priority">
          <PropertyMenu
            label="Priority"
            value={
              <>
                <Flag size={14} strokeWidth={1.75} style={{ color: priority.color ?? 'var(--color-fg-3)' }} />
                {priority.label}
              </>
            }
            items={PRIORITIES.map((p) => ({
              value: p.value,
              label: p.label,
              icon: <Flag size={14} strokeWidth={1.75} style={{ color: p.color ?? 'var(--color-fg-3)' }} />,
              onSelect: () => void save(() => repos.tasks.update(task.id, { priority: p.value })),
            }))}
          />
        </Property>
        <Property name="Project">
          <PropertyMenu
            label="Project"
            value={
              project ? (
                <>
                  <span className="size-2 rounded-pill" style={{ background: identityVar(project.color) }} />
                  <span className="truncate">{project.name}</span>
                </>
              ) : (
                'No project'
              )
            }
            items={[
              {
                value: 'none',
                label: 'No project',
                onSelect: () => void save(() => repos.tasks.update(task.id, { projectId: null })),
              },
              ...(choices.data?.projects ?? []).map((p) => ({
                value: p.id,
                label: p.name,
                icon: <span className="size-2 rounded-pill" style={{ background: identityVar(p.color) }} />,
                onSelect: () => void save(() => repos.tasks.update(task.id, { projectId: p.id })),
              })),
            ]}
          />
        </Property>
        <Property name="Source note">
          {task.sourceNoteId && task.sourceNoteTitle ? (
            <Link
              className="ds-control inline-flex max-w-full items-center gap-2 rounded text-body text-fg-2 hover:text-fg"
              to={`/note/${task.sourceNoteId}`}
            >
              <NotebookText size={14} strokeWidth={1.75} className="shrink-0" />
              <span className="truncate">{task.sourceNoteTitle}</span>
            </Link>
          ) : (
            <span className="text-body text-fg-3">No source note</span>
          )}
        </Property>
      </div>
      {choices.error && (
        <div className="mt-2">
          <Banner
            tone="danger"
            action={
              <Button size="sm" onClick={() => void choices.refetch()}>
                Retry
              </Button>
            }
          >
            Could not load people and projects.
          </Banner>
        </div>
      )}
      <label className="mt-6 block font-mono text-mono-label text-fg-3">
        Description
        <textarea
          aria-label="Description"
          value={body}
          onChange={(e) => setBody(e.target.value)}
          onBlur={saveText}
          placeholder="Add a description…"
          className="ds-control mt-2 min-h-32 w-full resize-y rounded-lg border border-line p-3 font-sans text-body-lg text-fg"
        />
      </label>
      <div className="mt-6">
        <UpdateThread taskId={task.id} />
      </div>
    </>
  );
}

export function TaskDetailSheet({ taskId, onClose }: { taskId: Id; onClose(): void }) {
  const task = useRepoQuery(['task-detail', taskId], ['tasks', 'task_updates', 'people', 'projects', 'notes'], (r) =>
    r.tasks.get(taskId),
  );
  return (
    <Dialog.Root
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/12" />
        <Dialog.Content
          aria-describedby={undefined}
          className="fixed inset-y-0 right-0 z-50 w-120 max-w-[calc(100vw-24px)] overflow-y-auto rounded-l-xl border border-line bg-surface p-6 shadow-e3 motion-safe:animate-[task-sheet-in_var(--dur-slow)_var(--ease-out)]"
        >
          <header className="mb-5 flex items-center justify-between">
            <Dialog.Title className="font-mono text-mono-label text-fg-3">Task details</Dialog.Title>
            <Dialog.Close
              aria-label="Close task details"
              className="ds-control flex size-8 items-center justify-center rounded-pill bg-subtle"
            >
              <X size={16} strokeWidth={1.75} />
            </Dialog.Close>
          </header>
          {task.isPending ? (
            <p role="status" className="text-body text-fg-3">
              Loading task…
            </p>
          ) : task.error ? (
            <Banner
              tone="danger"
              action={
                <Button size="sm" onClick={() => void task.refetch()}>
                  Retry
                </Button>
              }
            >
              Could not load task.
            </Banner>
          ) : task.data ? (
            <TaskFields key={taskId} task={task.data} />
          ) : (
            <p className="text-body text-fg-3">This task is no longer available.</p>
          )}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
