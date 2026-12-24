import { useState } from 'react';
import { Ellipsis } from 'lucide-react';
import { useNavigate } from 'react-router';
import { useRepoQuery, useRepos } from '../../data/query';
import type { NoteDetail } from '../../data/types';
import { Button, Dialog, Menu, toast } from '../../design';
import { getPlatform } from '../../platform';
import { exportNoteMarkdown } from './exportNote';
import { VersionHistoryDialog } from './VersionHistoryDialog';
export function NoteMenu({
  note,
  flush,
  onInsertImage,
}: {
  note: NoteDetail;
  flush: () => Promise<void>;
  onInsertImage(): void;
}) {
  const repos = useRepos();
  const navigate = useNavigate();
  const [history, showHistory] = useState(false);
  const [move, setMove] = useState<'category' | 'project' | null>(null);
  const categories = useRepoQuery(['categories'], ['categories', 'notes'], (r) => r.categories.list());
  const projects = useRepoQuery(['projects'], ['projects', 'notes'], (r) => r.projects.list());
  function run(operation: () => Promise<unknown>) {
    void operation().catch((error) => toast({ message: String(error), tone: 'warning' }));
  }
  return (
    <>
      <Menu
        trigger={
          <button
            aria-label="Note menu"
            className="ds-control flex size-8 items-center justify-center rounded-pill hover:bg-hover"
          >
            <Ellipsis size={16} strokeWidth={1.75} />
          </button>
        }
        items={[
          {
            value: 'pin',
            label: note.pinned ? 'Unpin' : 'Pin',
            onSelect: () => run(() => repos.notes.setPinned(note.id, !note.pinned)),
          },
          {
            value: 'private',
            label: note.aiExcluded ? 'Allow AI' : 'Private from AI',
            onSelect: () => run(() => repos.notes.setPrivate(note.id, !note.aiExcluded)),
          },
          { value: 'category', label: 'Move to category…', onSelect: () => setMove('category') },
          { value: 'project', label: 'Move to project…', onSelect: () => setMove('project') },
          { value: 'history', label: 'Version history', onSelect: () => showHistory(true) },
          { value: 'image', label: 'Insert image…', onSelect: onInsertImage },
          {
            value: 'export',
            label: 'Export as Markdown',
            onSelect: () =>
              run(async () => {
                await flush();
                await exportNoteMarkdown(getPlatform(), repos, note.id);
              }),
          },
          {
            value: 'trash',
            label: 'Move to trash',
            destructive: true,
            onSelect: () =>
              run(async () => {
                await flush();
                await repos.notes.trash(note.id);
                navigate('/notes');
                toast({
                  message: 'Note moved to trash',
                  action: { label: 'Undo', onAction: () => run(() => repos.notes.restore(note.id)) },
                });
              }),
          },
        ]}
      />
      <VersionHistoryDialog noteId={note.id} open={history} onOpenChange={showHistory} beforeRestore={flush} />
      <Dialog
        title={`Move to ${move ?? 'category'}`}
        description="Choose a destination. Your choice is locked from AI."
        open={move !== null}
        onOpenChange={(open) => {
          if (!open) setMove(null);
        }}
      >
        <div className="flex flex-wrap gap-2">
          {(move === 'category' ? categories.data : projects.data)?.map((entity) => (
            <Button
              key={entity.id}
              onClick={() =>
                run(async () => {
                  await repos.notes.setFiling(
                    note.id,
                    move === 'category' ? { categoryId: entity.id } : { projectId: entity.id },
                    'user',
                  );
                  setMove(null);
                })
              }
            >
              {entity.name}
            </Button>
          ))}
          <Button
            onClick={() =>
              run(async () => {
                await repos.notes.setFiling(
                  note.id,
                  move === 'category' ? { categoryId: null } : { projectId: null },
                  'user',
                );
                setMove(null);
              })
            }
          >
            None
          </Button>
        </div>
      </Dialog>
    </>
  );
}
