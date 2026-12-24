import { Mark, mergeAttributes } from '@tiptap/core';

export const Hashtag = Mark.create({
  name: 'hashtag',
  inclusive: false,
  parseHTML: () => [{ tag: 'span[data-type="hashtag"]' }],
  renderHTML: ({ HTMLAttributes }) => [
    'span',
    mergeAttributes(HTMLAttributes, { 'data-type': 'hashtag', class: 'editor-hashtag' }),
    0,
  ],
  markdownTokenName: 'hashtag',
  markdownTokenizer: {
    name: 'hashtag',
    level: 'inline',
    start: '#',
    tokenize(src, tokens) {
      if (/[\p{L}\p{N}_-]$/u.test(tokens.at(-1)?.raw ?? '')) return undefined;
      const match = /^#[\p{L}\p{N}_][\p{L}\p{N}_-]*/u.exec(src);
      if (!match) return undefined;
      return { type: 'hashtag', raw: match[0], text: match[0] };
    },
  },
  parseMarkdown: (token, helpers) => helpers.applyMark('hashtag', [helpers.createTextNode(token.text ?? '')]),
  renderMarkdown: (node, helpers) => helpers.renderChildren(node),
});
