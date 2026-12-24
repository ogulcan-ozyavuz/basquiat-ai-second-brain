import { Node, mergeAttributes } from '@tiptap/core';

export const Wikilink = Node.create({
  name: 'wikilink',
  group: 'inline',
  inline: true,
  atom: true,
  addAttributes() {
    return {
      title: {
        default: '',
        parseHTML: (el) => el.getAttribute('data-title'),
        renderHTML: (attrs) => ({ 'data-title': attrs.title }),
      },
      noteId: {
        default: null,
        parseHTML: (el) => el.getAttribute('data-note-id'),
        renderHTML: (attrs) => ({ 'data-note-id': attrs.noteId }),
      },
      color: {
        default: null,
        parseHTML: (el) => el.getAttribute('data-color'),
        renderHTML: (attrs) => ({ 'data-color': attrs.color }),
      },
    };
  },
  parseHTML: () => [{ tag: 'span[data-type="wikilink"]' }],
  renderHTML: ({ node, HTMLAttributes }) => [
    'span',
    mergeAttributes(HTMLAttributes, {
      'data-type': 'wikilink',
      class: 'editor-wikilink',
      'data-resolved': Boolean(node.attrs.noteId),
    }),
    node.attrs.title,
  ],
  renderText: ({ node }) => `[[${node.attrs.title}]]`,
  markdownTokenName: 'wikilink',
  markdownTokenizer: {
    name: 'wikilink',
    level: 'inline',
    start: '[[',
    tokenize(src) {
      const match = /^\[\[([^\]\n]+)\]\]/.exec(src);
      if (!match) return undefined;
      return { type: 'wikilink', raw: match[0], title: match[1] };
    },
  },
  parseMarkdown: (token, helpers) => helpers.createNode('wikilink', { title: token.title, noteId: null }),
  renderMarkdown: (node) => `[[${node.attrs?.title ?? ''}]]`,
});
