import type { NoteDetail } from '../../data/types';
import type { ActionTool } from './tools';
export function needsReview(
  tool: ActionTool,
  note: NoteDetail,
  options: { newEntity?: boolean; unknownHandle?: boolean; category?: boolean; project?: boolean } = {},
) {
  return (
    tool === 'replace_note' ||
    !!options.unknownHandle ||
    !!options.newEntity ||
    (tool === 'set_filing' &&
      ((!!options.category && note.categorySource === 'user') || (!!options.project && note.projectSource === 'user')))
  );
}
