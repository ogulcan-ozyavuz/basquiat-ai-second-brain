import { Link, useNavigate } from 'react-router';
import { Sparkles } from 'lucide-react';
import type { Category, NoteListItem, Project } from '../../data/types';
import { Avatar, Chip, identityVar, toast } from '../../design';
import { useRepos } from '../../data/query';
import { formatTime } from '../../lib/dates';
export function NoteRow({
  note,
  category,
  project,
  selected,
  onSelect,
}: {
  note: NoteListItem;
  category?: Category;
  project?: Project;
  selected?: boolean;
  onSelect?: () => void;
}) {
  const repos = useRepos();
  const navigate = useNavigate();
  return (
    <article
      data-testid="note-row"
      className={`notes-row rounded-lg border px-4 py-3.5 ${Date.now() - note.createdAt < FRESH_MS ? 'notes-row-new' : ''} ${selected ? 'border-line bg-subtle' : 'border-transparent hover:bg-hover'}`}
      draggable
      onDragStart={(event) => {
        event.dataTransfer.setData('application/x-basquiat-note', note.id);
        event.dataTransfer.effectAllowed = 'move';
      }}
      // The whole row opens the note (DESIGN §6.12); the title link and Retry chip handle their own clicks.
      onClick={(event) => {
        if (!(event.target as Element).closest('a,button')) navigate(`/note/${note.id}`);
      }}
      onFocus={onSelect}
    >
      <div className="flex items-center gap-2">
        <span
          className="size-2 shrink-0 rounded-pill"
          style={{ background: category ? identityVar(category.color) : 'var(--color-fg-4)' }}
        />
        <Link
          to={`/note/${note.id}`}
          className={`ds-control min-w-0 flex-1 truncate rounded-xs text-heading ${note.titleSource === 'ai' ? 'text-fg-2' : 'text-fg'}`}
        >
          {note.title || 'Untitled note'}
          {note.titleSource === 'ai' && <Sparkles className="ml-1 inline" size={12} strokeWidth={1.75} />}
        </Link>
        <time className="font-mono text-mono-num text-fg-3">{formatTime(note.createdAt)}</time>
      </div>
      <div className="mt-1.5 flex items-center gap-3 pl-4">
        <p className="line-clamp-2 min-w-0 flex-1 text-body text-fg-2">{note.snippet || 'No additional text'}</p>
        <span className="flex -space-x-1">
          {note.people.slice(0, 3).map((p) => (
            <Avatar key={p.id} name={p.name} color={p.color} size={20} />
          ))}
          {note.people.length > 3 && <span className="pl-2 text-small text-fg-3">+{note.people.length - 3}</span>}
        </span>
      </div>
      <div className="mt-1.5 flex flex-wrap gap-1.5 pl-4">
        {category && (
          <Chip className="h-6" color={category.color}>
            {category.name}
          </Chip>
        )}
        {project && (
          <Chip className="h-6" variant="project" color={project.color}>
            {project.name}
          </Chip>
        )}
        {!note.aiExcluded &&
          (['pending', 'queued', 'running'].includes(note.aiStatus) ? (
            <Chip variant="ai" className="notes-shimmer h-6">
              Organizing…
            </Chip>
          ) : (
            note.aiStatus === 'failed' && (
              <Chip
                className="h-6"
                variant="status"
                status="blocked"
                onClick={() => {
                  void repos.jobs
                    .enqueue('classify', note.id)
                    .catch((error) => toast({ message: String(error), tone: 'warning' }));
                }}
              >
                AI failed · Retry
              </Chip>
            )
          ))}
      </div>
    </article>
  );
}

/** Rows created this recently slide in (DESIGN §3.8 list insertions); older rows don't re-animate while scrolling. */
const FRESH_MS = 5000;
