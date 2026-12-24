import { useState } from 'react';
import { useRepos, useRepoQuery } from '../../data/query';
import { Button, Dialog, toast } from '../../design';
import type { NoteListItem } from '../../data/types';
export function TrashPage() {
  const repos = useRepos();
  const notes = useRepoQuery(['trash'], ['notes', 'people', 'note_people'], (r) => r.notes.listTrash());
  const [deleting, setDeleting] = useState<NoteListItem | null>(null);
  const [busy, setBusy] = useState(false);
  async function restore(id: string) {
    try {
      await repos.notes.restore(id);
      await notes.refetch();
      toast({ message: 'Note restored', tone: 'success' });
    } catch {
      toast({ message: 'Could not restore note', tone: 'warning' });
    }
  }
  async function purge() {
    if (!deleting || busy) return;
    setBusy(true);
    try {
      await repos.notes.purge(deleting.id);
      setDeleting(null);
      await notes.refetch();
      toast({ message: 'Note deleted forever' });
    } catch {
      toast({ message: 'Could not delete note', tone: 'warning' });
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="h-full overflow-auto px-8 pt-7 pb-30">
      <h1 className="text-title-lg">Trash</h1>
      <p className="mt-2 mb-6 text-body text-fg-3">Deleted notes are kept for 30 days.</p>
      {notes.isPending && <p className="text-body text-fg-3">Loading deleted notes…</p>}
      {notes.isError && (
        <p role="alert" className="text-body text-danger-fg">
          Could not load Trash.
        </p>
      )}
      {notes.data?.length === 0 && (
        <div className="rounded-lg border border-line p-8 text-center text-body text-fg-3">Trash is empty</div>
      )}
      {notes.data?.map((note) => (
        <article key={note.id} className="mb-3 flex items-center gap-3 rounded-lg border border-line p-4">
          <div className="min-w-0 flex-1">
            <h2 className="truncate text-heading">{note.title || 'Untitled note'}</h2>
            <p className="truncate text-small text-fg-3">{note.snippet}</p>
          </div>
          <Button aria-label={`Restore ${note.title}`} onClick={() => void restore(note.id)}>
            Restore
          </Button>
          <Button aria-label={`Delete ${note.title} forever`} onClick={() => setDeleting(note)}>
            Delete forever
          </Button>
        </article>
      ))}
      <Dialog
        title="Delete note forever?"
        description="This permanently deletes the note and its version history. This cannot be undone."
        open={!!deleting}
        onOpenChange={(open) => {
          if (!open && !busy) setDeleting(null);
        }}
        footer={
          <>
            <Button disabled={busy} onClick={() => setDeleting(null)}>
              Cancel
            </Button>
            <Button disabled={busy} onClick={() => void purge()}>
              Delete forever
            </Button>
          </>
        }
      >
        {deleting?.title || 'Untitled note'}
      </Dialog>
    </section>
  );
}
