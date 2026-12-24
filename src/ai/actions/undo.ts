import { NoteConflictError } from '../../data/repos';
import { z } from 'zod';
import type { Id } from '../../data/types';
import type { AiDeps } from '../deps';
const filing = z.object({
  categoryId: z.string().nullable(),
  categorySource: z.enum(['user', 'ai']).nullable(),
  projectId: z.string().nullable(),
  projectSource: z.enum(['user', 'ai']).nullable(),
});
export async function undoAction(
  actionId: Id,
  deps: Pick<AiDeps, 'repos'>,
): Promise<{ ok: true } | { ok: false; reason: string }> {
  const conflict = (reason: string) => ({ ok: false as const, reason });
  const action = await deps.repos.aiLog.getAction(actionId);
  if (!action || action.state !== 'applied') return conflict('Action is not applied');
  const request = await deps.repos.aiLog.getRequest(action.requestId);
  if (!request?.noteId) return conflict('The note is missing');
  const { repos } = deps;
  try {
    switch (action.tool) {
      case 'append_to_note':
      case 'replace_note': {
        const inverse = z
          .object({ restore_version_id: z.string(), expectedContentHash: z.string() })
          .parse(action.inverse);
        try {
          await repos.versions.restore(inverse.restore_version_id, {
            expectedContentHash: inverse.expectedContentHash,
          });
        } catch (error) {
          if (error instanceof NoteConflictError)
            return conflict("Can't undo: the note was changed after AI edited it");
          throw error;
        }
        break;
      }
      case 'set_filing': {
        const v = z
          .object({
            previous: filing,
            expected: z.object({ categoryId: z.string().nullable(), projectId: z.string().nullable() }),
          })
          .parse(action.inverse);
        if (!(await repos.notes.restoreFiling(request.noteId, v.previous, v.expected)))
          return conflict("Can't undo: filing was changed after AI set it");
        break;
      }
      case 'create_task': {
        const v = z
          .object({ delete_task_id: z.string(), expectedUpdatedAt: z.number(), expectedLastActivityAt: z.number() })
          .parse(action.inverse);
        const task = await repos.tasks.get(v.delete_task_id);
        if (
          !task ||
          task.deletedAt !== null ||
          task.updatedAt !== v.expectedUpdatedAt ||
          task.lastActivityAt !== v.expectedLastActivityAt
        )
          return conflict("Can't undo: the task was changed after AI created it");
        await repos.tasks.remove(task.id);
        break;
      }
      case 'create_note': {
        const v = z.object({ trash_note_id: z.string(), expectedContentHash: z.string() }).parse(action.inverse);
        const note = await repos.notes.get(v.trash_note_id);
        if (!note || note.deletedAt !== null || note.contentHash !== v.expectedContentHash)
          return conflict("Can't undo: the note was changed after AI created it");
        await repos.notes.trash(note.id);
        break;
      }
      case 'link_notes': {
        const v = z.object({ delete_link_id: z.string() }).parse(action.inverse);
        await repos.links.remove(v.delete_link_id);
        break;
      }
      default:
        return conflict('Unknown action');
    }
    await repos.aiLog.setActionState(actionId, 'undone');
    return { ok: true };
  } catch (e) {
    return conflict(e instanceof Error ? e.message : 'Could not undo action');
  }
}
export async function undoRequest(requestId: Id, deps: Pick<AiDeps, 'repos'>) {
  const actions = await deps.repos.aiLog.actionsForRequest(requestId);
  const results = [];
  for (const action of [...actions].reverse())
    if (action.state === 'applied') results.push({ actionId: action.id, ...(await undoAction(action.id, deps)) });
  return results;
}
