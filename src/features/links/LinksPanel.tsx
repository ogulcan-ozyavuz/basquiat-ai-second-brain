import { useState } from 'react';
import { useNavigate } from 'react-router';
import { Link2, Sparkles, Folder, X } from 'lucide-react';
import type { Id, LinkedNoteRef } from '../../data/types';
import { useRepoQuery, useRepos } from '../../data/query';
import { SectionCard, IconButton, Button } from '../../design';
import { formatShortDate } from '../../lib/dates';
import { emitUiEvent } from '../../app/uiEvents';

export function LinksPanel({ noteId }: { noteId: Id }) {
  const repos = useRepos(),
    navigate = useNavigate();
  const [error, setError] = useState('');
  const query = useRepoQuery(['links', noteId], ['notes', 'note_links', 'projects'], (r) => r.links.forNote(noteId));
  const categories = useRepoQuery(['link-categories'], ['categories'], (r) => r.categories.list());
  const reject = async (id: string) => {
    try {
      await repos.links.reject(id);
      await query.refetch();
    } catch {
      setError('Could not remove this link. Please try again.');
    }
  };
  const row = (item: LinkedNoteRef, ai: boolean) => {
    const color = categories.data?.find((c) => c.id === item.categoryId)?.color;
    return (
      <div
        key={item.linkId ?? item.noteId}
        className="group flex min-h-11 items-center gap-2 rounded-md px-2 py-2 hover:bg-hover"
      >
        <span
          className="size-2 shrink-0 rounded-pill"
          style={{ background: color ? `var(--color-id-${color})` : 'var(--color-gray-300)' }}
        />
        <button className="min-w-0 flex-1 text-left" onClick={() => navigate(`/note/${item.noteId}`)}>
          <span className="block truncate text-label text-fg">{item.title || 'Untitled note'}</span>
          {ai && item.reason && <span className="block text-small text-fg-3">{item.reason}</span>}
        </button>
        <span className="shrink-0 text-small text-fg-3 group-hover:hidden group-focus-within:hidden">
          {formatShortDate(item.createdAt, Date.now())}
        </span>
        <div className="flex items-center opacity-0 group-hover:opacity-100 group-focus-within:opacity-100">
          <IconButton
            label="Insert link"
            variant="ghost"
            size={28}
            onClick={() =>
              emitUiEvent('basquiat:insert-link', { noteId, targetNoteId: item.noteId, title: item.title })
            }
          >
            <Link2 size={14} strokeWidth={1.75} />
          </IconButton>
          {ai && item.linkId && (
            <IconButton label="Not related" variant="ghost" size={28} onClick={() => void reject(item.linkId!)}>
              <X size={14} strokeWidth={1.75} />
            </IconButton>
          )}
        </div>
      </div>
    );
  };
  if (query.isPending)
    return (
      <div className="p-4 text-small text-fg-3" role="status">
        Loading links…
      </div>
    );
  if (query.isError)
    return (
      <div role="alert" className="p-4">
        Could not load links. <Button onClick={() => void query.refetch()}>Retry</Button>
      </div>
    );
  return (
    <div className="space-y-3 p-4">
      {error && (
        <p role="alert" className="text-small text-danger-fg">
          {error}
        </p>
      )}
      {[
        {
          title: 'Linked mentions',
          rows: query.data.backlinks,
          icon: Link2,
          ai: false,
          empty: 'No notes link here yet.',
        },
        {
          title: 'Related by AI',
          rows: query.data.aiRelated,
          icon: Sparkles,
          ai: true,
          empty: 'AI hasn’t found related notes yet.',
        },
        {
          title: 'Same project',
          rows: query.data.sameProject,
          icon: Folder,
          ai: false,
          empty: 'No other notes in this project.',
        },
      ].map((section) => (
        <SectionCard
          key={section.title}
          title={section.title}
          meta={section.rows.length ? String(section.rows.length) : undefined}
          icon={<section.icon size={12} strokeWidth={1.75} />}
        >
          {section.rows.length ? (
            section.rows.map((item) => row(item, section.ai))
          ) : (
            <p className="text-small text-fg-3">{section.empty}</p>
          )}
        </SectionCard>
      ))}
    </div>
  );
}
