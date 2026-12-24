import Mention, { type MentionOptions } from '@tiptap/extension-mention';
import { mergeAttributes } from '@tiptap/core';
import type { PersonRef } from '../../../data/types';
import type { NoteSuggestion } from '../types';

/** Portable Markdown stores handles, never the display label or database ID. */
export const PersonMention = Mention.extend<MentionOptions<PersonRef | NoteSuggestion, PersonRef | NoteSuggestion>>({
  addAttributes() {
    return {
      ...this.parent?.(),
      handle: {
        default: '',
        parseHTML: (el) => el.getAttribute('data-handle'),
        renderHTML: (attrs) => ({ 'data-handle': attrs.handle }),
      },
      color: {
        default: null,
        parseHTML: (el) => el.getAttribute('data-color'),
        renderHTML: (attrs) => ({ 'data-color': attrs.color }),
      },
    };
  },
  markdownTokenName: 'mention',
  markdownTokenizer: {
    name: 'mention',
    level: 'inline',
    start: '@',
    tokenize(src, tokens) {
      if (/[\p{L}\p{N}._-]$/u.test(tokens.at(-1)?.raw ?? '')) return undefined;
      const match = /^@([\p{L}\p{N}_](?:[\p{L}\p{N}._-]*[\p{L}\p{N}_-])?)/u.exec(src);
      if (!match) return undefined;
      return { type: 'mention', raw: match[0], handle: match[1] };
    },
  },
  parseMarkdown: (token, helpers) => helpers.createNode('mention', { handle: token.handle, label: null, id: null }),
  renderMarkdown: (node) => `@${node.attrs?.handle || node.attrs?.id || ''}`,
}).configure({
  renderText: ({ node }) => `@${node.attrs.handle}`,
  renderHTML: ({ options, node }) => [
    'span',
    mergeAttributes(options.HTMLAttributes, { class: 'editor-mention' }),
    [
      'span',
      { class: 'editor-mention-avatar', 'aria-hidden': 'true', 'data-color': node.attrs.color },
      String(node.attrs.label || node.attrs.handle)
        .slice(0, 1)
        .toLocaleUpperCase('tr'),
    ],
    `@${node.attrs.label || node.attrs.handle}`,
  ],
});
