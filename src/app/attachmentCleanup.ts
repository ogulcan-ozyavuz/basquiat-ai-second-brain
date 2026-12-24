import type { Db } from '../data/db';
import { mentionedAttachmentNames } from '../lib/attachments';
import type { Platform } from '../platform/types';

/** A pasted image is saved before the note's autosave; anything younger may still be about to be referenced. */
export const ORPHAN_AGE_MS = 24 * 3_600_000;

/**
 * Deletes stored images no note mentions (PRODUCT F4 §9): neither a note body (trashed notes included, so
 * restore keeps working) nor a saved version (so version restore keeps working). Runs at main-window startup.
 */
export async function removeOrphanAttachments(
  db: Db,
  attachments: Pick<Platform['attachments'], 'list' | 'remove'>,
  now: number,
): Promise<string[]> {
  const old = (await attachments.list()).filter((file) => now - file.modifiedAt >= ORPHAN_AGE_MS);
  if (old.length === 0) return [];
  const rows = await db.select<{ body: string }>(
    `SELECT body_md AS body FROM notes WHERE body_md LIKE '%attachments/%'
     UNION ALL SELECT body_md AS body FROM note_versions WHERE body_md LIKE '%attachments/%'`,
  );
  const referenced = new Set(rows.flatMap((row) => mentionedAttachmentNames(row.body)));
  const orphans = old.map((file) => file.name).filter((name) => !referenced.has(name));
  if (orphans.length) await attachments.remove(orphans);
  return orphans;
}
