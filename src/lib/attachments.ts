// Images in notes (PRODUCT F4 §9). Files live in `<app data>/attachments/<ULID>.<ext>`; Markdown references them
// as `![alt](attachments/<name>)`, which also resolves next to an exported note.

export type ImageExtension = 'png' | 'jpg' | 'gif' | 'webp';
export const IMAGE_MIME: Record<ImageExtension, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  gif: 'image/gif',
  webp: 'image/webp',
};
/** Same limit as the Rust side (`attachments.rs`). */
export const MAX_IMAGE_BYTES = 25 * 1024 * 1024;

const NAME = '[0-9A-Za-z]{10,40}\\.(?:png|jpg|gif|webp)';
const NAME_ONLY = new RegExp(`^${NAME}$`);
const SRC_ONLY = new RegExp(`^attachments/(${NAME})$`);
/** `![alt](attachments/name)` (or `../attachments/name` in an export) with an optional `<…>` wrapper and title. */
const IMAGE_REFERENCE = new RegExp(
  `(!\\[(?:[^\\]\\\\]|\\\\.)*\\]\\(<?)(?:\\.\\./)*attachments/(${NAME})(?=>?(?:\\s+"[^"]*")?\\))`,
  'g',
);
/** Any mention of a stored file, image syntax or not; used where keeping a file by mistake is the safe error. */
const ANY_REFERENCE = new RegExp(`attachments/(${NAME})`, 'g');

export const isAttachmentName = (name: string): boolean => NAME_ONLY.test(name);
export const attachmentSrc = (name: string): string => `attachments/${name}`;
/** The stored file name an image `src` points to, or null for any other URL. */
export function attachmentName(src: string): string | null {
  return SRC_ONLY.exec(src)?.[1] ?? null;
}

/** Every stored image a note body references, in order of first appearance. */
export function attachmentNames(md: string): string[] {
  return [...new Set([...md.matchAll(IMAGE_REFERENCE)].map((match) => match[2]!))];
}

/** Every stored file a text mentions in any form (links, code, raw paths). */
export function mentionedAttachmentNames(text: string): string[] {
  return [...new Set([...text.matchAll(ANY_REFERENCE)].map((match) => match[1]!))];
}

/** Rewrites image references for a Markdown file one or more folders below the export root (`prefix` `../`). */
export function relocateAttachments(md: string, prefix: string): string {
  return md.replace(IMAGE_REFERENCE, (_, opening: string, name: string) => `${opening}${prefix}attachments/${name}`);
}

/** The image type a file's first bytes prove, independent of its name or MIME label. */
export function imageExtension(bytes: Uint8Array): ImageExtension | null {
  const starts = (...signature: number[]) => signature.every((byte, index) => bytes[index] === byte);
  if (starts(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)) return 'png';
  if (starts(0xff, 0xd8, 0xff)) return 'jpg';
  if (starts(0x47, 0x49, 0x46, 0x38) && (bytes[4] === 0x37 || bytes[4] === 0x39) && bytes[5] === 0x61) return 'gif';
  if (
    starts(0x52, 0x49, 0x46, 0x46) &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  )
    return 'webp';
  return null;
}
