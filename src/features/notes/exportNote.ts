import type { Repos } from '../../data/repos/types';
import { attachmentNames } from '../../lib/attachments';
import type { Platform } from '../../platform/types';

/** Export as Markdown (PRODUCT F17): the note file, plus its images in `attachments/` next to it. */
export async function exportNoteMarkdown(platform: Platform, repos: Repos, noteId: string): Promise<void> {
  const file = await repos.exporter.noteMarkdown(noteId);
  const path = await platform.files.saveText({ defaultName: file.fileName, content: file.content });
  const names = attachmentNames(file.content);
  if (path === null || names.length === 0) return;
  await platform.attachments.copyTo(path.slice(0, path.lastIndexOf('/')), names);
}
