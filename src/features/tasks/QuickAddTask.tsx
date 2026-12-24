import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router';
import { CalendarDays, ChevronDown, Flag, Folder, Plus, UserRound } from 'lucide-react';
import { useRepoQuery, useRepos } from '../../data/query';
import type { Id, TaskStatus } from '../../data/types';
import { parseTask, type TaskTokenKind } from '../../lib/parseTask';
import { formatShortDate, todayIso } from '../../lib/dates';
import { Avatar, Button, Chip, Menu, toast } from '../../design';
import { onUiEvent } from '../../app/uiEvents';

const TOKEN_ICONS = { assignee: UserRound, due: CalendarDays, priority: Flag, project: Folder } as const;
export function QuickAddTask({
  status = 'todo',
  assigneeId = null,
  team = false,
  primary = false,
  openRequest = 0,
}: {
  status?: TaskStatus;
  assigneeId?: Id | null;
  team?: boolean;
  primary?: boolean;
  openRequest?: number;
}) {
  const repos = useRepos();
  const context = useRepoQuery(['task-parse-context'], ['people', 'projects', 'notes', 'tasks'], async (r) => ({
    people: await r.people.list({ teamOnly: true }),
    projects: await r.projects.list(),
  }));
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const [ignore, setIgnore] = useState<TaskTokenKind[]>([]);
  const [selectedPerson, setSelectedPerson] = useState(assigneeId ?? '');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const parsed = parseTask(
    text,
    { today: todayIso(), people: context.data?.people ?? [], projects: context.data?.projects ?? [] },
    { ignore },
  );
  const [params, setParams] = useSearchParams();
  useEffect(() => {
    if (openRequest) setOpen(true);
  }, [openRequest]);
  useEffect(() => (primary ? onUiEvent('basquiat:quick-add-task', () => setOpen(true)) : undefined), [primary]);
  useEffect(() => {
    const draft = params.get('taskDraft');
    if (!primary || draft === null) return;
    setText(draft);
    setOpen(true);
    const next = new URLSearchParams(params);
    next.delete('taskDraft');
    setParams(next, { replace: true });
  }, [primary, params, setParams]);
  const personId =
    parsed.assignee?.kind === 'person'
      ? parsed.assignee.personId
      : parsed.assignee?.kind === 'me'
        ? null
        : selectedPerson || null;
  const person = context.data?.people.find((p) => p.id === personId);
  const selectedPersonData = context.data?.people.find((p) => p.id === selectedPerson);
  /** Chips show what a token resolved to (DESIGN §6.15), not the raw `@ayse` / `!high` text. */
  function tokenLabel(kind: TaskTokenKind, raw: string) {
    if (kind === 'assignee') return parsed.assignee?.kind === 'me' ? 'Me' : (person?.name ?? raw);
    if (kind === 'due') return parsed.dueDate ? formatShortDate(parsed.dueDate, Date.now()) : raw;
    if (kind === 'priority') return parsed.priority[0]!.toUpperCase() + parsed.priority.slice(1);
    return context.data?.projects.find((p) => p.id === parsed.projectId)?.name ?? raw;
  }
  function close() {
    setOpen(false);
    setText('');
    setIgnore([]);
    setError('');
  }
  async function submit() {
    if (saving || !context.data) return;
    if (!parsed.title.trim()) {
      setError('Add a task title');
      return;
    }
    if (parsed.assignee?.kind === 'unknown' || parsed.assignee?.kind === 'not_team') {
      setError('Choose a team member or remove the assignee token');
      return;
    }
    if (team && !personId && parsed.assignee?.kind !== 'me') {
      setError('Choose a team member');
      return;
    }
    setSaving(true);
    try {
      await repos.tasks.create({
        title: parsed.title,
        status,
        assigneeId: personId,
        projectId: parsed.projectId,
        dueDate: parsed.dueDate,
        priority: parsed.priority,
        createdVia: 'board',
      });
      toast({ message: person ? `Added to ${person.name}'s tasks` : 'Task added', tone: 'success' });
      close();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not add task');
    } finally {
      setSaving(false);
    }
  }
  if (!open)
    return (
      <button
        type="button"
        className="ds-control flex h-9 w-full items-center gap-2 rounded-lg px-2 text-small text-fg-3 hover:bg-hover"
        onClick={() => setOpen(true)}
      >
        <Plus size={14} strokeWidth={1.75} />
        Add task
      </button>
    );
  return (
    <form
      className="space-y-2 rounded-lg border border-ink-700 bg-surface p-3 shadow-e1"
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
    >
      <input
        autoFocus
        aria-label="Task title"
        className="w-full bg-transparent text-label outline-none"
        placeholder="What needs to happen?"
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          setIgnore([]);
          setError('');
        }}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            e.stopPropagation();
            close();
          }
        }}
      />
      {team && !assigneeId && parsed.assignee?.kind !== 'person' && (
        <Menu
          items={(context.data?.people ?? []).map((p) => ({
            value: p.id,
            label: p.name,
            icon: <Avatar name={p.name} color={p.color} size={20} />,
            onSelect: () => setSelectedPerson(p.id),
          }))}
          trigger={
            <button
              type="button"
              aria-label="Assign new task"
              className="ds-control inline-flex h-7 items-center gap-1.5 rounded-pill bg-subtle px-2.5 text-small text-fg-2 hover:bg-hover-on-subtle"
            >
              {selectedPersonData ? (
                <>
                  <Avatar name={selectedPersonData.name} color={selectedPersonData.color} size={20} />
                  {selectedPersonData.name}
                </>
              ) : (
                'Choose teammate'
              )}
              <ChevronDown size={14} strokeWidth={1.75} className="text-fg-3" />
            </button>
          }
        />
      )}
      {parsed.tokens.length > 0 && (
        <div className="flex flex-wrap gap-1" aria-label="Parsed task details">
          {parsed.tokens.map((token) => {
            const Icon = TOKEN_ICONS[token.kind];
            return (
              <Chip
                key={`${token.kind}-${token.start}`}
                variant="filter"
                leading={<Icon size={14} strokeWidth={1.75} />}
                onRemove={() => setIgnore([...ignore, token.kind])}
                removeLabel={`Ignore ${token.kind}`}
              >
                {tokenLabel(token.kind, token.text)}
              </Chip>
            );
          })}
        </div>
      )}
      <p className="text-caption text-fg-3">{person ? `Goes to Team board · ${person.name}` : 'Goes to My tasks'}</p>
      {(error || context.error) && (
        <p role="alert" className="text-small text-danger">
          {error || 'Could not load task suggestions'}
        </p>
      )}
      <div className="flex justify-end gap-1">
        <Button type="button" variant="ghost" size="sm" onClick={close}>
          Cancel
        </Button>
        <Button type="submit" size="sm" disabled={saving || !context.data}>
          Add task
        </Button>
      </div>
    </form>
  );
}
