import { Node, mergeAttributes } from '@tiptap/core';

/** A single escaped trigger stays one visible character, but retains its literal intent. */
export const EscapedLiteral = Node.create({
  name: 'escapedLiteral',
  group: 'inline',
  inline: true,
  atom: true,
  selectable: false,
  addAttributes: () => ({
    char: {
      default: '',
      parseHTML: (element) => element.getAttribute('data-char'),
      renderHTML: (attributes) => ({ 'data-char': attributes.char }),
    },
  }),
  parseHTML: () => [{ tag: 'span[data-type="escapedLiteral"]' }],
  renderHTML: ({ node, HTMLAttributes }) => [
    'span',
    mergeAttributes(HTMLAttributes, { 'data-type': 'escapedLiteral' }),
    node.attrs.char,
  ],
  renderText: ({ node }) => node.attrs.char,
  markdownTokenName: 'escapedLiteral',
  markdownTokenizer: {
    name: 'escapedLiteral',
    level: 'inline',
    start: '\\',
    tokenize(src) {
      const match = /^\\([@#\[])/.exec(src);
      if (!match) return undefined;
      return { type: 'escapedLiteral', raw: match[0], char: match[1] };
    },
  },
  parseMarkdown: (token, helpers) => helpers.createNode('escapedLiteral', { char: token.char }),
  renderMarkdown: (node) => `\\${node.attrs?.char ?? ''}`,
});
