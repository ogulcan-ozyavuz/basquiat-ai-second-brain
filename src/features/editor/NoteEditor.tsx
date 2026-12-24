import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { EditorContent, useEditor } from '@tiptap/react';
import { Extension, type Editor, type Range } from '@tiptap/core';
import { Placeholder } from '@tiptap/extensions';
import { PluginKey } from '@tiptap/pm/state';
import Suggestion, { findSuggestionMatch } from '@tiptap/suggestion';
import { normalizeForSearch } from '../../lib/normalize';
import { isLinkableTitle } from '../../data/extract';
import {
  editorExtensions,
  editorJsonToMarkdown,
  markdownToEditorJson,
  restoreWikilinkTargets,
  titleKey,
  wikilinkTargets,
} from './markdown';
import { PersonMention } from './extensions/mention';
import { Find, findInEditor } from './find';
import { suggestionRenderer, type SuggestionItem } from './SuggestionMenu';
import type { NoteEditorHandle, NoteEditorProps, WikilinkInsertionTarget } from './types';
import './editor.css';

/** Insert JSON text nodes; never let dictation/clipboard strings enter an HTML parser. */
function insertLiteral(editor: Editor, text: string) {
  if (!editor.isEditable || !text) return;
  if (editor.state.selection.$from.parent.type.spec.code) {
    editor.view.dispatch(editor.state.tr.insertText(text));
    return;
  }
  const lines = text.replace(/\r\n?/g, '\n').split('\n');
  editor.commands.insertContent(
    lines.length === 1
      ? { type: 'text', text }
      : lines.map((line) => ({ type: 'paragraph', content: line ? [{ type: 'text', text: line }] : [] })),
  );
}

function insertPinnedWikilink(editor: Editor, target: WikilinkInsertionTarget, range: Range = editor.state.selection) {
  // `[[Plan [v2]]]` would read back as "Plan [v2" (data/extract.ts): such titles can't be linked.
  if (!editor.isEditable || !isLinkableTitle(target.title)) return;
  editor
    .chain()
    .focus()
    .insertContentAt(range, [
      { type: 'wikilink', attrs: { title: target.title, noteId: target.noteId, color: target.color ?? null } },
      { type: 'text', text: ' ' },
    ])
    .command(({ tr }) => {
      // Both autocomplete and the public handle re-pin the title in one transaction.
      tr.doc.descendants((node, pos) => {
        if (node.type.name === 'wikilink' && titleKey(node.attrs.title) === titleKey(target.title)) {
          tr.setNodeMarkup(pos, undefined, { ...node.attrs, noteId: target.noteId, color: target.color ?? null });
        }
      });
      return true;
    })
    .run();
}

export const NoteEditor = forwardRef<NoteEditorHandle, NoteEditorProps>(function NoteEditor(props, ref) {
  const current = useRef(props);
  current.current = props;
  const acceptedValue = useRef(props.valueMd);
  const emittedValue = useRef<string | undefined>(undefined);
  const [initialContent] = useState(() =>
    restoreWikilinkTargets(markdownToEditorJson(props.valueMd), props.initialWikilinkTargets ?? []),
  );
  const editor = useEditor({
    immediatelyRender: true,
    shouldRerenderOnTransaction: false,
    extensions: [
      ...editorExtensions().filter((extension) => extension.name !== 'mention'),
      PersonMention.configure({
        suggestion: {
          char: '@',
          pluginKey: new PluginKey('peopleSuggestions'),
          items: async ({ query }) => {
            const normalized = normalizeForSearch(query);
            const people = await current.current.suggestions.people(normalized);
            return people.filter((person) =>
              normalizeForSearch(`${person.name} ${person.handle}`).includes(normalized),
            );
          },
          render: suggestionRenderer(),
          command: ({
            editor,
            range,
            props: item,
          }: {
            editor: Editor;
            range: { from: number; to: number };
            props: SuggestionItem;
          }) => {
            if (!('handle' in item)) return;
            editor
              .chain()
              .focus()
              .insertContentAt(range, [
                { type: 'mention', attrs: { id: item.id, handle: item.handle, label: item.name, color: item.color } },
                { type: 'text', text: ' ' },
              ])
              .run();
          },
        },
      }),
      Extension.create({
        name: 'wikilinkSuggestions',
        addProseMirrorPlugins() {
          return [
            Suggestion<SuggestionItem, SuggestionItem>({
              editor: this.editor,
              char: '[[',
              allowSpaces: true,
              allowedPrefixes: null,
              pluginKey: new PluginKey('wikilinkSuggestions'),
              findSuggestionMatch(config) {
                const match = findSuggestionMatch(config);
                return match && !match.query.includes(']') ? match : null;
              },
              allow: ({ state, range }) =>
                !state.doc.resolve(range.from).parent.type.spec.code &&
                !state.doc
                  .resolve(range.from)
                  .marks()
                  .some((mark) => mark.type.spec.code),
              items: async ({ query }) => {
                const normalized = normalizeForSearch(query);
                const notes = await current.current.suggestions.notes(normalized);
                return notes
                  .filter((note) => isLinkableTitle(note.title) && normalizeForSearch(note.title).includes(normalized))
                  .sort((a, b) => b.updatedAt - a.updatedAt);
              },
              render: suggestionRenderer(),
              command: ({ editor, range, props: item }) => {
                if (!('title' in item)) return;
                insertPinnedWikilink(editor, { title: item.title, noteId: item.id, color: item.color }, range);
              },
            }),
          ];
        },
      }),
      Placeholder.configure({ placeholder: () => current.current.placeholder ?? '' }),
      Find,
    ],
    content: initialContent,
    editable: props.editable ?? true,
    autofocus: props.autoFocus ? 'end' : false,
    editorProps: {
      attributes: {
        role: 'textbox',
        'aria-label': props.placeholder || 'Note body',
        'aria-multiline': 'true',
        spellcheck: 'true',
      },
      handlePaste(_view, event) {
        const text = event.clipboardData?.getData('text/plain');
        if (text === undefined || !editor) return false;
        event.preventDefault();
        insertLiteral(editor, text);
        return true;
      },
      handleKeyDown(view, event) {
        if (
          event.key === 'Enter' &&
          event.metaKey &&
          !event.isComposing &&
          !view.composing &&
          current.current.onSubmit &&
          view.editable
        ) {
          event.preventDefault();
          current.current.onSubmit();
          return true;
        }
        return false;
      },
    },
    onUpdate({ editor }) {
      const json = editor.getJSON();
      const md = editorJsonToMarkdown(json);
      emittedValue.current = md;
      current.current.onChange(md, { wikilinkTargets: wikilinkTargets(json) });
    },
    onBlur: () => current.current.onBlur?.(),
  });
  useEffect(() => {
    if (!editor) return;
    editor.setEditable(props.editable ?? true, false);
  }, [editor, props.editable]);
  useEffect(() => {
    if (!editor || props.valueMd === acceptedValue.current) return;
    acceptedValue.current = props.valueMd;
    if (props.valueMd === emittedValue.current) return;
    emittedValue.current = undefined;
    editor.commands.setContent(
      restoreWikilinkTargets(markdownToEditorJson(props.valueMd), props.initialWikilinkTargets ?? []),
      { emitUpdate: false },
    );
  }, [editor, props.valueMd, props.initialWikilinkTargets]);
  useImperativeHandle(
    ref,
    () => ({
      focus: () => {
        editor?.commands.focus();
      },
      find: (query) => (editor ? findInEditor(editor, query) : 0),
      clearFind: () => {
        if (editor) findInEditor(editor, '');
      },
      insertText: (text) => {
        if (editor) insertLiteral(editor, text);
      },
      insertWikilink: (target) => {
        if (editor) insertPinnedWikilink(editor, target);
      },
    }),
    [editor],
  );
  return (
    <div className={`note-editor note-editor--${props.variant} ${props.className ?? ''}`}>
      <EditorContent editor={editor} />
    </div>
  );
});
