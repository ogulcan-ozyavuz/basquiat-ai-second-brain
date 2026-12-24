import { Extension, type Editor } from '@tiptap/core';
import { Plugin, PluginKey } from '@tiptap/pm/state';
import { Decoration, DecorationSet } from '@tiptap/pm/view';
import type { Node } from '@tiptap/pm/model';
import { normalizeForSearch } from '../../lib/normalize';

const findKey = new PluginKey<{ query: string; decorations: DecorationSet; count: number }>('editorFind');
function matches(doc: Node, query: string) {
  const decorations: Decoration[] = [];
  let count = 0;
  const needle = normalizeForSearch(query);
  if (!needle) return { decorations: DecorationSet.empty, count: 0 };
  doc.descendants((block, blockPos) => {
    if (!block.isTextblock) return;
    let text = '';
    const starts: number[] = [];
    const ends: number[] = [];
    block.forEach((node, offset) => {
      if (!node.isText) {
        const label = normalizeForSearch(
          node.type.name === 'wikilink'
            ? node.attrs.title
            : node.type.name === 'mention'
              ? `@${node.attrs.label || node.attrs.handle}`
              : '',
        );
        let matched = false;
        for (let at = label.indexOf(needle); at !== -1; at = label.indexOf(needle, at + needle.length)) {
          count++;
          matched = true;
        }
        const pos = blockPos + 1 + offset;
        if (matched) decorations.push(Decoration.node(pos, pos + node.nodeSize, { class: 'editor-find-match' }));
        text += '\0';
        starts.push(pos);
        ends.push(pos + node.nodeSize);
        return;
      }
      let at = blockPos + 1 + offset;
      for (const char of node.text!) {
        const folded = /\s/u.test(char) ? ' ' : normalizeForSearch(char);
        for (const unit of folded) {
          // Keep original UTF-16 positions, including decomposed accents and astral characters.
          text += unit;
          for (let i = 0; i < unit.length; i++) {
            starts.push(at);
            ends.push(at + char.length);
          }
        }
        if (!folded && ends.length) ends[ends.length - 1] = at + char.length;
        at += char.length;
      }
    });
    for (let at = text.indexOf(needle); at !== -1; at = text.indexOf(needle, at + needle.length)) {
      decorations.push(Decoration.inline(starts[at], ends[at + needle.length - 1], { class: 'editor-find-match' }));
      count++;
    }
    return false;
  });
  return { decorations: DecorationSet.create(doc, decorations), count };
}
export const Find = Extension.create({
  name: 'editorFind',
  addProseMirrorPlugins: () => [
    new Plugin({
      key: findKey,
      state: {
        init: () => ({ query: '', decorations: DecorationSet.empty, count: 0 }),
        apply(tr, previous) {
          const query = tr.getMeta(findKey) as string | undefined;
          if (query === undefined && !tr.docChanged) return previous;
          const nextQuery = query ?? previous.query;
          return { query: nextQuery, ...matches(tr.doc, nextQuery) };
        },
      },
      props: { decorations: (state) => findKey.getState(state)?.decorations },
    }),
  ],
});
export function findInEditor(editor: Editor, query: string): number {
  editor.view.dispatch(editor.state.tr.setMeta(findKey, query));
  return findKey.getState(editor.state)?.count ?? 0;
}
