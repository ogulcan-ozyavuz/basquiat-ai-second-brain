import { lazy, Suspense, useState } from 'react';
import { Link } from 'react-router';
import type { Citation } from '../../data/types';
import { useRepoQuery } from '../../data/query';
import { formatShortDate } from '../../lib/dates';
import { identityVar, Tooltip } from '../../design';
const TaskDetailSheet = lazy(() =>
  import('../tasks/TaskDetailSheet').then((module) => ({ default: module.TaskDetailSheet })),
);
export function CitationChip({
  citation,
  number,
  inline = false,
}: {
  citation: Citation;
  number: number;
  inline?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const result = useRepoQuery(
    ['ai-citation', citation.kind, citation.id],
    ['notes', 'categories', 'projects', 'people', 'note_people', 'note_topics', 'topics', 'tasks', 'task_updates'],
    async (r) => {
      if (citation.kind === 'note') {
        const note = await r.notes.get(citation.id);
        if (!note || note.aiExcluded || note.deletedAt !== null) return null;
        const category = note.categoryId ? await r.categories.get(note.categoryId) : null;
        return { title: note.title || 'Untitled note', date: note.createdAt, color: category?.color };
      }
      const task = await r.tasks.get(citation.id);
      if (!task || task.deletedAt !== null) return null;
      if (task.sourceNoteId) {
        const source = await r.notes.get(task.sourceNoteId);
        if (!source || source.aiExcluded || source.deletedAt !== null) return null;
      }
      return { title: task.title, date: task.createdAt, color: task.projectColor ?? undefined };
    },
  );
  if (!result.data) return null;
  const source = result.data;
  const className = inline
    ? 'ds-control mx-0.5 inline-flex size-[18px] items-center justify-center rounded-full bg-subtle align-baseline font-mono text-[11px] text-fg-2'
    : 'ds-control inline-flex max-w-full items-center gap-2 rounded-md border border-line bg-surface px-2.5 py-2 text-left';
  const content = inline ? (
    number
  ) : (
    <>
      <span className="font-mono text-small text-fg-3">[{number}]</span>
      <span
        className="size-1.5 shrink-0 rounded-full"
        style={{ background: source.color ? identityVar(source.color) : 'var(--color-fg-3)' }}
      />
      <span className="min-w-0">
        <span className="block truncate text-label">{source.title}</span>
        <span className="block text-small text-fg-3">{formatShortDate(source.date, Date.now())}</span>
      </span>
    </>
  );
  const trigger =
    citation.kind === 'note' ? (
      <Link
        className={className}
        title={source.title}
        aria-label={`Open source ${number}: ${source.title}`}
        to={`/note/${citation.id}`}
      >
        {content}
      </Link>
    ) : (
      <button
        type="button"
        className={className}
        title={source.title}
        aria-label={`Open source ${number}: ${source.title}`}
        onClick={() => setOpen(true)}
      >
        {content}
      </button>
    );
  return (
    <>
      {inline ? (
        <Tooltip
          content={
            <span>
              <strong className="block text-label">{source.title}</strong>
              <span className="text-small">{formatShortDate(source.date, Date.now())}</span>
            </span>
          }
        >
          {trigger}
        </Tooltip>
      ) : (
        trigger
      )}
      {open && (
        <Suspense fallback={<span role="status">Opening task…</span>}>
          <TaskDetailSheet taskId={citation.id} onClose={() => setOpen(false)} />
        </Suspense>
      )}
    </>
  );
}
