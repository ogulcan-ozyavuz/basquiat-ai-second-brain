// Web dev mode keeps images in memory as blob URLs (the web database is in-memory too), so paste, drop and
// the image picker work in the browser and in Playwright.
import { IMAGE_MIME, imageExtension, MAX_IMAGE_BYTES } from '../lib/attachments';
import { newId } from '../lib/ids';
import type { Platform } from './types';

export function createWebAttachments(): Platform['attachments'] {
  const stored = new Map<string, { url: string; modifiedAt: number }>();
  async function save(bytes: Uint8Array) {
    if (bytes.byteLength > MAX_IMAGE_BYTES) throw new Error("Images over 25 MB can't be added");
    const ext = imageExtension(bytes);
    if (!ext) throw new Error('Only PNG, JPEG, GIF and WebP images can be added');
    const name = `${newId()}.${ext}`;
    const copy = new Uint8Array(bytes);
    stored.set(name, { url: URL.createObjectURL(new Blob([copy], { type: IMAGE_MIME[ext] })), modifiedAt: Date.now() });
    return name;
  }
  return {
    save,
    async pick() {
      const input = document.createElement('input');
      input.type = 'file';
      input.multiple = true;
      input.accept = Object.values(IMAGE_MIME).join(',');
      const files = await new Promise<File[]>((resolve) => {
        input.addEventListener('change', () => resolve([...(input.files ?? [])]), { once: true });
        input.addEventListener('cancel', () => resolve([]), { once: true });
        input.click();
      });
      const names: string[] = [];
      for (const file of files) names.push(await save(new Uint8Array(await file.arrayBuffer())));
      return names;
    },
    displayUrl: (name) => stored.get(name)?.url ?? '',
    async list() {
      return [...stored].map(([name, { modifiedAt }]) => ({ name, modifiedAt }));
    },
    async remove(names) {
      for (const name of names) {
        const entry = stored.get(name);
        if (entry) URL.revokeObjectURL(entry.url);
        stored.delete(name);
      }
    },
    // Web exports are browser downloads of the Markdown only; there is no folder to copy images into.
    async copyTo() {
      return [];
    },
  };
}
