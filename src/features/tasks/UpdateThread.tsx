import { useState } from 'react';
import ReactMarkdown from 'react-markdown';
import { markdownComponents } from '../../app/MarkdownLink';
import { ArrowRight, CirclePlus } from 'lucide-react';
import { useRepoQuery, useRepos } from '../../data/query';
import { Avatar, Button } from '../../design';
import { formatRelative } from '../../lib/dates';
import { statusLabels } from './useBoardDnd';
import type { TaskStatus, TaskUpdate } from '../../data/types';
function updateLabel(update: TaskUpdate, names: Map<string, string>) {
  if (update.kind === 'created') return 'Task created';
  try {
    const value = JSON.parse(update.body) as { to: string | null };
    if (update.kind === 'status') return `Moved to ${statusLabels[value.to as TaskStatus] ?? value.to}`;
    if (update.kind === 'assignee') return `Assigned to ${value.to ? (names.get(value.to) ?? 'team member') : 'Me'}`;
    if (update.kind === 'due') return value.to ? `Due date set to ${value.to}` : 'Due date removed';
    return `Priority changed to ${value.to}`;
  } catch {
    return 'Task updated';
  }
}
export function UpdateThread({ taskId }: { taskId: string }) {
  const repos = useRepos();
  const query = useRepoQuery(['task-updates', taskId], ['task_updates', 'people'], async (r) => ({
    updates: await r.taskUpdates.list(taskId),
    people: await r.people.list({ includeArchived: true }),
  }));
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const names = new Map(query.data?.people.map((p) => [p.id, p.name]));
  return (
    <section className="space-y-4 border-t border-line pt-5">
      <h2 className="text-heading">Updates</h2>
      {query.error && (
        <p role="alert">
          Could not load updates.{' '}
          <button className="underline" onClick={() => void query.refetch()}>
            Retry
          </button>
        </p>
      )}
      {query.data?.updates.map((update) => (
        <div key={update.id} className="flex gap-3">
          {update.kind === 'comment' ? (
            <Avatar name="You" me size={28} />
          ) : (
            <span className="flex size-5 shrink-0 items-center justify-center rounded-pill border border-line text-fg-3">
              {update.kind === 'created' ? (
                <CirclePlus size={12} strokeWidth={1.75} />
              ) : (
                <ArrowRight size={12} strokeWidth={1.75} />
              )}
            </span>
          )}
          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between gap-2">
              <span className={update.kind === 'comment' ? 'text-heading' : 'text-small text-fg-3'}>
                {update.kind === 'comment' ? 'You' : updateLabel(update, names)}
              </span>
              <time
                dateTime={new Date(update.createdAt).toISOString()}
                className="shrink-0 rounded-pill bg-subtle px-2 py-0.5 text-caption text-fg-3"
              >
                {formatRelative(update.createdAt, Date.now())}
              </time>
            </div>
            {update.kind === 'comment' && (
              <div className="mt-1 whitespace-pre-wrap text-body text-fg-2">
                <ReactMarkdown components={markdownComponents}>{update.body}</ReactMarkdown>
              </div>
            )}
          </div>
        </div>
      ))}
      <form
        className="space-y-2"
        onSubmit={async (e) => {
          e.preventDefault();
          if (!text.trim() || saving) return;
          setSaving(true);
          setError('');
          try {
            await repos.taskUpdates.addComment(taskId, text.trim());
            setText('');
          } catch (e) {
            setError(e instanceof Error ? e.message : 'Could not add update');
          } finally {
            setSaving(false);
          }
        }}
      >
        <textarea
          aria-label="Write an update"
          placeholder="Write an update…"
          value={text}
          onChange={(e) => setText(e.target.value)}
          className="ds-control min-h-22 w-full resize-y rounded-lg border border-line bg-surface p-3 text-body"
        />
        {error && (
          <p role="alert" className="text-small text-danger">
            {error}
          </p>
        )}
        <div className="flex justify-end">
          <Button type="submit" size="sm" disabled={!text.trim() || saving}>
            Post update
          </Button>
        </div>
      </form>
    </section>
  );
}
