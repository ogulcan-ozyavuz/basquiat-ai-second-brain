import { useState } from 'react';
import { FilePlus2, FolderKanban, Link2, SquareCheckBig, SquarePen, Undo2 } from 'lucide-react';
import type { AiAction } from '../../data/types';
import { Button, IconButton, ObsidianButton } from '../../design';
import { DiffView } from './DiffView';
export function ProposedChangeRow({
  action,
  before,
  busy,
  onApply,
  onDiscard,
  onUndo,
}: {
  action: AiAction;
  before: { title: string; bodyMd: string };
  busy: boolean;
  onApply(): void;
  onDiscard(): void;
  onUndo(): void;
}) {
  const [review, setReview] = useState(action.tool === 'replace_note');
  const input = action.input as Record<string, unknown>;
  const reviewReason =
    action.inverse &&
    typeof action.inverse === 'object' &&
    'reviewReason' in action.inverse &&
    typeof action.inverse.reviewReason === 'string'
      ? action.inverse.reviewReason
      : null;
  const labels: Record<string, string> = {
    replace_note: 'Rewrite note',
    append_to_note: 'Append to note',
    create_task: 'Create task',
    create_note: 'Create note',
    link_notes: 'Link notes',
    set_filing: 'Update filing',
  };
  const Icon =
    action.tool === 'create_task'
      ? SquareCheckBig
      : action.tool === 'create_note'
        ? FilePlus2
        : action.tool === 'link_notes'
          ? Link2
          : action.tool === 'set_filing'
            ? FolderKanban
            : SquarePen;
  const detail = [
    input.title,
    input.assignee_handle ? `Assign to @${String(input.assignee_handle).replace(/^@/, '')}` : null,
    input.due_date ? `Due ${input.due_date}` : null,
    input.category,
    input.project,
  ]
    .filter((value) => typeof value === 'string')
    .join(' · ');
  return (
    <div
      className={`rounded-lg bg-subtle p-3 ${action.state === 'undone' || action.state === 'rejected' ? 'opacity-60' : ''}`}
    >
      <div className="flex min-h-7 items-center gap-2">
        <span className="flex size-7 shrink-0 items-center justify-center rounded-full border border-line">
          <Icon size={14} strokeWidth={1.75} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-label">{labels[action.tool] ?? action.tool}</p>
          {detail && (
            <p className="truncate text-small text-fg-3" title={detail}>
              {detail}
            </p>
          )}
        </div>
        {action.state === 'applied' && (
          <>
            <span className="rounded-pill bg-id-emerald/12 px-2 py-1 text-small text-status-done-fg">Applied</span>
            <IconButton label="Undo change" size={28} variant="ghost" disabled={busy} onClick={onUndo}>
              <Undo2 size={14} strokeWidth={1.75} />
            </IconButton>
          </>
        )}
        {action.state === 'proposed' && (
          <>
            <Button size="sm" disabled={busy} onClick={() => setReview(!review)}>
              Review
            </Button>
            <ObsidianButton size="sm" disabled={busy} onClick={onApply}>
              Apply
            </ObsidianButton>
          </>
        )}
        {action.state === 'undone' && <span className="text-small text-fg-4">Undone</span>}
        {action.state === 'rejected' && <span className="text-small text-fg-4">Discarded</span>}
      </div>
      {action.state === 'proposed' && reviewReason && <p className="mt-2 text-small text-fg-3">{reviewReason}</p>}
      {review && action.state === 'proposed' && (
        <div className="mt-3 space-y-2">
          {typeof input.title === 'string' && action.tool === 'replace_note' && (
            <DiffView before={before.title} after={input.title} />
          )}
          {typeof input.body_md === 'string' && (
            <DiffView before={action.tool === 'replace_note' ? before.bodyMd : ''} after={input.body_md} />
          )}
          {action.tool !== 'replace_note' && (
            <pre className="whitespace-pre-wrap break-words text-small text-fg-2">{JSON.stringify(input, null, 2)}</pre>
          )}
          <Button size="sm" variant="ghost" disabled={busy} onClick={onDiscard}>
            Discard
          </Button>
        </div>
      )}
    </div>
  );
}
