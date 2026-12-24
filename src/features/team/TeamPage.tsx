import { useState } from 'react';
import { Link } from 'react-router';
import { useRepoQuery } from '../../data/query';
import { todayIso } from '../../lib/dates';
import { Avatar, Segmented } from '../../design';
import { Board } from '../tasks/Board';
import { TaskDetailSheet } from '../tasks/TaskDetailSheet';
import type { Grouping } from '../tasks/useBoardDnd';
import { TeamFilters } from './TeamFilters';
import { useTaskSelection } from '../tasks/useTaskSelection';
export function TeamPage() {
  const [grouping, setGrouping] = useState<Grouping>('status');
  const [selected, setSelected] = useState<string[]>([]);
  const [older, setOlder] = useState(false);
  const [taskId, setTaskId] = useTaskSelection();
  const today = todayIso();
  const query = useRepoQuery(
    ['team-task-board', selected, older, grouping, today],
    ['tasks', 'task_updates', 'people', 'projects', 'notes'],
    async (r) => {
      const scope = { scope: 'team' as const, personIds: selected.length ? selected : undefined };
      return {
        cards: await r.tasks.board(scope, { today, doneWithinDays: older || grouping === 'person' ? null : 7 }),
        people: await r.people.list({ teamOnly: true }),
        stats: await r.tasks.teamStats(today),
        older: await r.tasks.olderDoneCount(scope, 7),
      };
    },
  );
  return (
    <div className="task-page flex h-full min-h-0 flex-col">
      <header className="space-y-4 px-8 pt-7 pb-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <h1 className="text-title-lg">Team</h1>
            <div className="flex -space-x-2">
              {query.data?.people.slice(0, 5).map((p) => (
                <Avatar key={p.id} name={p.name} color={p.color} size={28} />
              ))}
            </div>
          </div>
          <div className="flex items-center gap-3">
            <Segmented
              label="Team grouping"
              value={grouping}
              onValueChange={(value) => setGrouping(value as Grouping)}
              items={[
                { value: 'status', label: 'By status' },
                { value: 'person', label: 'By person' },
              ]}
            />
            <Link to="?settings=team" className="ds-control rounded-lg px-2 py-1 text-small text-fg-3 hover:text-fg">
              Manage team
            </Link>
          </div>
        </div>
        <TeamFilters people={query.data?.people ?? []} selected={selected} onChange={setSelected} />
      </header>
      {query.error ? (
        <div role="alert" className="mx-6 rounded-lg border border-line p-4">
          Could not load team tasks.{' '}
          <button className="underline" onClick={() => void query.refetch()}>
            Retry
          </button>
        </div>
      ) : query.isPending ? (
        <div role="status" className="mx-6 h-80 animate-pulse rounded-xl bg-subtle">
          Loading team tasks…
        </div>
      ) : (
        <Board
          cards={query.data.cards}
          today={today}
          team
          grouping={grouping}
          people={query.data.people.filter((p) => !selected.length || selected.includes(p.id))}
          stats={query.data.stats}
          onOpen={setTaskId}
          olderCount={older ? 0 : query.data.older}
          onShowOlder={() => setOlder(true)}
        />
      )}
      {taskId && <TaskDetailSheet taskId={taskId} onClose={() => setTaskId(null)} />}
    </div>
  );
}
