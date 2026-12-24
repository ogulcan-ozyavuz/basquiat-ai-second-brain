import { useNavigate } from 'react-router';
import { X } from 'lucide-react';
import { useRepoQuery } from '../../data/query';
import { Button, IconButton } from '../../design';
import { formatShortDate } from '../../lib/dates';
export function NodePreviewCard({ noteId, onClose }: { noteId: string; onClose: () => void }) {
  const navigate = useNavigate();
  const query = useRepoQuery(
    ['graph-preview', noteId],
    ['notes', 'categories', 'projects', 'note_people', 'people', 'note_topics', 'topics'],
    async (r) => {
      const note = await r.notes.get(noteId);
      if (!note) return null;
      const [categories, projects] = await Promise.all([r.categories.list(), r.projects.list()]);
      return {
        note,
        category: categories.find((c) => c.id === note.categoryId),
        project: projects.find((p) => p.id === note.projectId),
      };
    },
  );
  return (
    <section
      aria-label="Note preview"
      className="w-80 max-w-full rounded-lg border border-line bg-surface p-4 shadow-e2"
    >
      <div className="flex items-start justify-between gap-2">
        <h2 className="text-heading">{query.data?.note.title || 'Note preview'}</h2>
        <IconButton label="Close preview" size={22} variant="ghost" onClick={onClose}>
          <X size={12} strokeWidth={1.75} />
        </IconButton>
      </div>
      {query.isPending ? (
        <p className="text-small text-fg-3">Loading note…</p>
      ) : query.isError ? (
        <p role="alert">
          Could not load note. <Button onClick={() => void query.refetch()}>Retry</Button>
        </p>
      ) : query.data ? (
        <>
          <p className="mt-1 text-small text-fg-3">{formatShortDate(query.data.note.createdAt, Date.now())}</p>
          <div className="my-3 flex gap-2">
            {[query.data.category, query.data.project].filter(Boolean).map((item) => (
              <span key={item!.id} className="flex items-center gap-1.5 rounded-pill bg-subtle px-2 py-1 text-caption">
                <span className="size-1.5 rounded-pill" style={{ background: `var(--color-id-${item!.color})` }} />
                {item!.name}
              </span>
            ))}
          </div>
          <p className="line-clamp-3 text-small text-fg-2">{query.data.note.aiSummary || query.data.note.bodyMd}</p>
          <div className="mt-4 flex gap-1">
            <Button size="sm" variant="subtle" onClick={() => navigate(`/note/${noteId}`)}>
              Open
            </Button>
            <Button size="sm" variant="ghost" onClick={() => navigate(`/note/${noteId}?panel=ask`)}>
              Ask AI about this
            </Button>
          </div>
        </>
      ) : (
        <p className="text-small text-fg-3">This note is no longer available.</p>
      )}
    </section>
  );
}
