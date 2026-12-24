import { useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router';
import { Ellipsis, Sparkles } from 'lucide-react';
import { useRepoQuery, useRepos } from '../../data/query';
import { TASK_STATUSES } from '../../data/types';
import { Avatar, Button, Chip, FolderTabs, Menu, SectionCard, Switch, toast } from '../../design';
import { EntityColor, EntityField } from './EntityFields';
import { NotesTimelinePage } from './NotesTimelinePage';
export function PersonPage() {
  const { id = '' } = useParams();
  const repos = useRepos();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const [tab, setTab] = useState('notes');
  const person = useRepoQuery(['person', id], ['people'], (r) => r.people.get(id));
  const tasks = useRepoQuery(['person-tasks', id], ['tasks', 'people', 'projects', 'notes', 'task_updates'], (r) =>
    r.tasks.board({ scope: 'team', personIds: [id] }),
  );
  if (person.isPending)
    return (
      <p role="status" className="p-8 text-body text-fg-3">
        Loading person…
      </p>
    );
  if (!person.data)
    return <p className="p-8 text-body text-fg-3">{person.error ? "Couldn't load person." : 'Person not found.'}</p>;
  const p = person.data;
  const header = (
    <div className="space-y-3">
      <div className="flex items-center gap-3">
        <Avatar name={p.name} color={p.color} size={40} />
        <div className="min-w-0 flex-1">
          <EntityField
            key={`name:${id}`}
            label="Person name"
            title
            value={p.name}
            onSave={(name) => repos.people.update(id, { name })}
          />
          <EntityField
            key={`role:${id}`}
            label="Role"
            value={p.role}
            onSave={(role) => repos.people.update(id, { role })}
          />
        </div>
        <Menu
          trigger={
            <button
              aria-label="Person menu"
              className="ds-control flex size-8 items-center justify-center rounded-pill hover:bg-hover"
            >
              <Ellipsis size={16} strokeWidth={1.75} />
            </button>
          }
          items={[
            {
              value: 'rename',
              label: 'Rename',
              onSelect: () => document.querySelector<HTMLInputElement>('[aria-label="Person name"]')?.focus(),
            },
            {
              value: 'archive',
              label: 'Archive',
              onSelect: () => {
                void repos.people
                  .archive(id)
                  .then(() => navigate('/notes'))
                  .catch((error) => toast({ message: String(error), tone: 'warning' }));
              },
            },
          ]}
        />
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Switch
          label="Team member"
          checked={p.isTeamMember}
          onCheckedChange={(isTeamMember) => {
            void repos.people
              .update(id, { isTeamMember })
              .catch((error) => toast({ message: String(error), tone: 'warning' }));
          }}
        />
        <Button
          size="sm"
          icon={<Sparkles size={14} strokeWidth={1.75} />}
          onClick={() => {
            const next = new URLSearchParams(params);
            next.set('panel', 'ask');
            setParams(next);
          }}
        >
          Ask AI about {p.name}
        </Button>
      </div>
      <EntityColor
        value={p.color}
        onChange={(color) => {
          void repos.people.update(id, { color }).catch((error) => toast({ message: String(error), tone: 'warning' }));
        }}
      />
      <FolderTabs
        label="Person sections"
        value={tab}
        onValueChange={setTab}
        items={[
          { value: 'notes', label: 'Notes' },
          { value: 'tasks', label: 'Tasks' },
        ]}
      />
    </div>
  );
  if (tab === 'notes')
    return <NotesTimelinePage key={id} scope={`person:${id}`} baseFilter={{ personId: id }} header={header} />;
  return (
    <section className="h-full overflow-auto px-8 pt-7 pb-10">
      {header}
      <div className="mt-5 space-y-3">
        {tasks.isPending ? (
          <p role="status">Loading tasks…</p>
        ) : tasks.error ? (
          <p role="alert">Couldn't load tasks.</p>
        ) : (
          TASK_STATUSES.map((status) => (
            <SectionCard
              key={status}
              title={{ todo: 'To do', in_progress: 'In progress', blocked: 'Blocked', done: 'Done' }[status]}
            >
              {tasks.data?.filter((task) => task.status === status).length ? (
                tasks.data
                  .filter((task) => task.status === status)
                  .map((task) => (
                    <Link
                      key={task.id}
                      to={`/team?task=${task.id}`}
                      className="ds-control mb-2 block rounded-md border border-line bg-surface p-3"
                    >
                      <div className="text-heading text-fg">{task.title}</div>
                      <div className="mt-2 flex gap-2">
                        {task.projectName && <Chip color={task.projectColor ?? 'violet'}>{task.projectName}</Chip>}
                        {task.dueDate && <Chip variant="due">{task.dueDate}</Chip>}
                      </div>
                    </Link>
                  ))
              ) : (
                <p className="text-fg-3">No tasks.</p>
              )}
            </SectionCard>
          ))
        )}
      </div>
    </section>
  );
}
