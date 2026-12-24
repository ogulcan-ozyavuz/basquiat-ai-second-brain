import { Node, mergeAttributes } from '@tiptap/core';

export interface NoteImageOptions {
  /** Maps the stored `src` (e.g. `attachments/<name>`) to a URL the webview can load. */
  resolveSrc(src: string): string;
}

const escapeAlt = (alt: string) => alt.replace(/[\\[\]]/g, '\\$&');
const formatUrl = (src: string) => (/[\s()<>]/.test(src) ? `<${src.replace(/[<>]/g, encodeURIComponent)}>` : src);
export function imageMarkdown(attrs: { src?: unknown; alt?: unknown; title?: unknown }): string {
  const title = typeof attrs.title === 'string' && attrs.title ? ` "${attrs.title.replace(/["\\]/g, '\\$&')}"` : '';
  return `![${escapeAlt(String(attrs.alt ?? ''))}](${formatUrl(String(attrs.src ?? ''))}${title})`;
}

/**
 * Images in notes (PRODUCT F4 §9, DESIGN §6.4). Inline atom so `![alt](src)` round-trips inside its paragraph;
 * CSS shows it as a block. The node keeps the canonical `src`; only the rendered `<img>` uses `resolveSrc`.
 */
export const NoteImage = Node.create<NoteImageOptions>({
  name: 'image',
  group: 'inline',
  inline: true,
  atom: true,
  selectable: true,
  draggable: true,
  addOptions: () => ({ resolveSrc: (src: string) => src }),
  addAttributes: () => ({
    src: { default: '' },
    alt: { default: '' },
    title: { default: null },
  }),
  parseHTML: () => [
    {
      tag: 'span[data-type="image"]',
      getAttrs: (element) => ({
        src: element.getAttribute('data-src') ?? '',
        alt: element.getAttribute('data-alt') ?? '',
        title: element.getAttribute('data-title'),
      }),
    },
  ],
  renderHTML({ node, HTMLAttributes }) {
    return [
      'span',
      mergeAttributes(HTMLAttributes, {
        'data-type': 'image',
        'data-src': node.attrs.src,
        'data-alt': node.attrs.alt,
        class: 'editor-image',
      }),
      ['img', { src: this.options.resolveSrc(node.attrs.src), alt: node.attrs.alt, draggable: 'false' }],
    ];
  },
  renderText: ({ node }) => imageMarkdown(node.attrs),
  addNodeView() {
    const resolve = this.options.resolveSrc;
    return ({ node: initial }) => {
      let node = initial;
      const dom = document.createElement('span');
      dom.className = 'editor-image';
      dom.dataset.type = 'image';
      dom.contentEditable = 'false';
      dom.draggable = true;
      const img = document.createElement('img');
      img.draggable = false;
      const missing = document.createElement('span');
      missing.className = 'editor-image-missing';
      missing.textContent = 'Image not found';
      img.addEventListener('load', () => dom.classList.remove('is-missing'));
      img.addEventListener('error', () => dom.classList.add('is-missing'));
      function render() {
        const url = resolve(String(node.attrs.src ?? ''));
        dom.dataset.src = node.attrs.src;
        img.alt = node.attrs.alt ?? '';
        dom.classList.toggle('is-missing', !url);
        if (url) img.src = url;
        else img.removeAttribute('src');
      }
      render();
      dom.append(img, missing);
      return {
        dom,
        update(next) {
          if (next.type !== node.type) return false;
          const changed = next.attrs.src !== node.attrs.src || next.attrs.alt !== node.attrs.alt;
          node = next;
          if (changed) render();
          return true;
        },
        ignoreMutation: () => true,
      };
    };
  },
  markdownTokenName: 'image',
  parseMarkdown: (token, helpers) =>
    helpers.createNode('image', { src: token.href ?? '', alt: token.text ?? '', title: token.title ?? null }),
  renderMarkdown: (node) => imageMarkdown(node.attrs ?? {}),
});
