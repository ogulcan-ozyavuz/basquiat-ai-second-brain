import { Extension, type JSONContent } from '@tiptap/core';
import StarterKit from '@tiptap/starter-kit';
import { TaskItem, TaskList } from '@tiptap/extension-list';
import { Markdown, MarkdownManager } from '@tiptap/markdown';
import { Plugin } from '@tiptap/pm/state';
import { PersonMention } from './extensions/mention';
import { Wikilink } from './extensions/wikilink';
import { Hashtag } from './extensions/hashtag';
import { EscapedLiteral } from './extensions/escapedLiteral';
import { NoteImage } from './extensions/image';
import type { NoteEditorProps, WikilinkTarget } from './types';

// This key intentionally folds case only: accents are meaningful in literal note titles.
export const titleKey = (title: string): string => title.toLowerCase();

/** Recognize completed inline syntax with a mapped transaction, never setContent. */
const InlineSyntax = Extension.create({
  name: 'inlineSyntax',
  addProseMirrorPlugins() {
    const editor = this.editor;
    return [
      new Plugin({
        appendTransaction(transactions, _old, state) {
          if (
            editor.view.composing ||
            !transactions.some((tr) => tr.docChanged || tr.getMeta('inlineSyntaxFlush')) ||
            transactions.some((tr) => tr.getMeta('inlineSyntax'))
          )
            return null;
          const tr = state.tr;
          const pins = new Map<string, { noteId: string; color: string | null }>();
          state.doc.descendants((node) => {
            if (node.type.name === 'wikilink' && node.attrs.noteId && !pins.has(titleKey(node.attrs.title)))
              pins.set(titleKey(node.attrs.title), { noteId: node.attrs.noteId, color: node.attrs.color });
          });
          state.doc.descendants((node, pos, parent) => {
            if (
              !node.isText ||
              parent?.type.spec.code ||
              node.marks.some((mark) => mark.type.spec.code || mark.type.name === 'link')
            )
              return;
            const text = node.text!;
            const pattern =
              /\[\[([^\]\n]+)\]\]|(^|[\s(])(@[\p{L}\p{N}_][\p{L}\p{N}._-]*|#[\p{L}\p{N}_][\p{L}\p{N}_-]*)(?=[\s,!?;:])/gu;
            for (const match of text.matchAll(pattern)) {
              const start = pos + match.index + (match[2]?.length ?? 0);
              const from = tr.mapping.map(start);
              const to = tr.mapping.map(pos + match.index + match[0].length);
              if (match[1]) {
                tr.replaceWith(
                  from,
                  to,
                  state.schema.nodes.wikilink.create(
                    { title: match[1], ...pins.get(titleKey(match[1])) },
                    undefined,
                    node.marks,
                  ),
                );
              } else if (match[3].startsWith('@')) {
                tr.replaceWith(
                  from,
                  to,
                  state.schema.nodes.mention.create({ handle: match[3].slice(1) }, undefined, node.marks),
                );
              } else if (!node.marks.some((mark) => mark.type.name === 'hashtag')) {
                tr.addMark(from, to, state.schema.marks.hashtag.create());
              }
            }
          });
          return tr.docChanged ? tr.setMeta('inlineSyntax', true) : null;
        },
        props: {
          handleDOMEvents: {
            compositionend() {
              queueMicrotask(() => {
                if (!editor.isDestroyed) editor.view.dispatch(editor.state.tr.setMeta('inlineSyntaxFlush', true));
              });
              return false;
            },
          },
        },
      }),
    ];
  },
});

/** Shared schema for the live editor and standalone Markdown conversion. */
export function editorExtensions() {
  return [
    StarterKit.configure({ link: { openOnClick: false, autolink: false } }),
    TaskList,
    TaskItem.configure({ nested: true }),
    PersonMention,
    Wikilink,
    Hashtag,
    EscapedLiteral,
    NoteImage,
    InlineSyntax,
    Markdown,
  ];
}
const markdown = new MarkdownManager({ extensions: editorExtensions() });
/** Nodes whose children are inline; an image anywhere else must sit in a paragraph. */
const INLINE_PARENTS = new Set(['paragraph', 'heading']);
/**
 * Tiptap's paragraph parser lifts a lone `![…](…)` out of its paragraph (it assumes block images); our image node
 * is inline, so put it back. The paragraph serializes to the same single line, keeping the round trip exact.
 */
function wrapImages(node: JSONContent): JSONContent {
  if (!node.content) return node;
  const inline = INLINE_PARENTS.has(node.type ?? '');
  return {
    ...node,
    content: node.content.map((child) =>
      child.type === 'image' && !inline ? { type: 'paragraph', content: [child] } : wrapImages(child),
    ),
  };
}
export function markdownToEditorJson(md: string): JSONContent {
  const json = wrapImages(markdown.parse(md));
  // MarkdownManager returns an empty content array for an empty document; ProseMirror needs a textblock.
  return json.content?.length ? json : { type: 'doc', content: [{ type: 'paragraph' }] };
}
export function editorJsonToMarkdown(json: JSONContent): string {
  return markdown.serialize(json);
}
export function wikilinkTargets(json: JSONContent): WikilinkTarget[] {
  const targets: WikilinkTarget[] = [];
  function visit(node: JSONContent) {
    if (node.type === 'wikilink') targets.push({ title: node.attrs?.title ?? '', noteId: node.attrs?.noteId ?? null });
    node.content?.forEach(visit);
  }
  visit(json);
  return targets;
}
export function restoreWikilinkTargets(
  json: JSONContent,
  targets: NonNullable<NoteEditorProps['initialWikilinkTargets']>,
): JSONContent {
  const pins = new Map<string, (typeof targets)[number]>();
  for (const target of targets) if (!pins.has(titleKey(target.title))) pins.set(titleKey(target.title), target);
  function visit(node: JSONContent): JSONContent {
    return {
      ...node,
      ...(node.type === 'wikilink'
        ? {
            attrs: {
              ...node.attrs,
              noteId: pins.get(titleKey(node.attrs?.title ?? ''))?.noteId ?? null,
              color: pins.get(titleKey(node.attrs?.title ?? ''))?.color ?? null,
            },
          }
        : {}),
      ...(node.content ? { content: node.content.map(visit) } : {}),
    };
  }
  return visit(json);
}
