import { useState } from 'react';
import { useRepoQuery } from '../../data/query';
import type { BoardFilter } from '../../data/repos/types';
import { todayIso } from '../../lib/dates';
import { Segmented } from '../../design';
import { Board } from './Board';
import { TaskFilters } from './TaskFilters';
import { TaskDetailSheet } from './TaskDetailSheet';
import { useTaskSelection } from './useTaskSelection';
export function MyTasksPage() {
  const [filter, setFilter] = useState<BoardFilter>({});
  const [view, setView] = useState('board');
  const [older, setOlder] = useState(false);
  const [taskId, setTaskId] = useTaskSelection();
  const today = todayIso();
  const query = useRepoQuery(
    ['my-task-board', filter, older, today],
    ['tasks', 'task_updates', 'people', 'projects', 'notes'],
    async (r) => ({
      cards: await r.tasks.board({ scope: 'mine' }, { ...filter, today, doneWithinDays: older ? null : 7 }),
      older: await r.tasks.olderDoneCount({ scope: 'mine' }, 7),
    }),
  );
  return (
    <div className="task-page flex h-full min-h-0 flex-col">
      <header className="flex flex-wrap items-center justify-between gap-4 px-8 pt-7 pb-5">
        <div className="flex items-center gap-3">
          <h1 className="text-title-lg">My tasks</h1>
          <span className="font-mono text-mono-num text-fg-3">{query.data?.cards.length ?? 0}</span>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <TaskFilters filter={filter} onChange={setFilter} />
          <Segmented
            label="Task view"
            value={view}
            onValueChange={setView}
            items={[
              { value: 'board', label: 'Board' },
              { value: 'list', label: 'List' },
            ]}
          />
        </div>
      </header>
      {query.error ? (
        <div role="alert" className="mx-6 rounded-lg border border-line p-4">
          Could not load tasks.{' '}
          <button onClick={() => void query.refetch()} className="underline">
            Retry
          </button>
        </div>
      ) : query.isPending ? (
        <div role="status" className="mx-6 h-80 animate-pulse rounded-xl bg-subtle">
          Loading tasks…
        </div>
      ) : (
        <Board
          cards={query.data.cards}
          today={today}
          list={view === 'list'}
          onOpen={setTaskId}
          olderCount={older ? 0 : query.data.older}
          onShowOlder={() => setOlder(true)}
        />
      )}
      {taskId && <TaskDetailSheet taskId={taskId} onClose={() => setTaskId(null)} />}
    </div>
  );
}
