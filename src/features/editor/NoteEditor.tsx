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
import { NoteImage } from './extensions/image';
import { Find, findInEditor } from './find';
import { suggestionRenderer, type SuggestionItem } from './SuggestionMenu';
import { toast } from '../../design';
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

/** Image files from a paste or drop, in order. Safari/WKWebView may list a pasted screenshot only in `items`. */
function imageFiles(data: DataTransfer | null | undefined): File[] {
  if (!data) return [];
  const files = Array.from(data.files ?? []);
  const fromItems = files.length
    ? []
    : Array.from(data.items ?? [])
        .filter((item) => item.kind === 'file')
        .map((item) => item.getAsFile());
  return [...files, ...fromItems].filter((file): file is File => file !== null && file.type.startsWith('image/'));
}
/** Copying image nodes puts their Markdown on the clipboard; pasting only such lines brings the images back. */
const IMAGE_LINE = /^!\[((?:[^\]\\]|\\.)*)\]\((attachments\/[0-9A-Za-z]{10,40}\.(?:png|jpg|gif|webp))\)$/;
function imageLines(text: string): Array<{ src: string; alt: string }> | null {
  const lines = text.trim().split(/\r?\n/).filter(Boolean);
  const images = lines.map((line) => IMAGE_LINE.exec(line.trim()));
  if (!lines.length || images.some((match) => !match)) return null;
  return images.map((match) => ({ src: match![2]!, alt: match![1]!.replace(/\\(.)/g, '$1') }));
}
function insertImageNodes(editor: Editor, images: Array<{ src: string; alt?: string }>, at?: number) {
  if (!editor.isEditable || editor.isDestroyed || !images.length) return;
  const position = at === undefined ? editor.state.selection.from : Math.min(at, editor.state.doc.content.size);
  editor
    .chain()
    .focus()
    .insertContentAt(
      position,
      images.map(({ src, alt }) => ({ type: 'image', attrs: { src, alt: alt ?? '' } })),
    )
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
      ...editorExtensions().filter((extension) => extension.name !== 'mention' && extension.name !== 'image'),
      NoteImage.configure({ resolveSrc: (src) => current.current.images?.displayUrl(src) ?? src }),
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
      handlePaste(view, event) {
        if (!editor) return false;
        const files = imageFiles(event.clipboardData);
        if (files.length && current.current.images) {
          event.preventDefault();
          if (view.editable) void saveAndInsert(editor, files);
          return true;
        }
        const text = event.clipboardData?.getData('text/plain');
        if (text === undefined) return false;
        event.preventDefault();
        const images = imageLines(text);
        if (images) insertImageNodes(editor, images);
        else insertLiteral(editor, text);
        return true;
      },
      handleDrop(view, event, _slice, moved) {
        if (moved || !editor) return false;
        const files = imageFiles(event.dataTransfer);
        if (!files.length) return false;
        // Swallow image drops everywhere: the webview would otherwise navigate to the file.
        event.preventDefault();
        if (!view.editable || !current.current.images) return true;
        const at = view.posAtCoords({ left: event.clientX, top: event.clientY })?.pos;
        void saveAndInsert(editor, files, at);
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
  /** Saves every image first, then inserts them together so they stay in order. */
  async function saveAndInsert(target: Editor, files: File[], at?: number) {
    const images = current.current.images;
    if (!images) return;
    const srcs: string[] = [];
    for (const file of files) {
      try {
        srcs.push(await images.save(file));
      } catch (error) {
        toast({ message: error instanceof Error ? error.message : String(error), tone: 'warning' });
      }
    }
    insertImageNodes(
      target,
      srcs.map((src) => ({ src })),
      at,
    );
  }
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
      insertImages: (srcs) => {
        if (editor)
          insertImageNodes(
            editor,
            srcs.map((src) => ({ src })),
          );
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
