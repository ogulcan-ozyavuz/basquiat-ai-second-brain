// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { createRef } from 'react';
import { Editor, type JSONContent } from '@tiptap/core';
import { EditorView } from '@tiptap/pm/view';
import fixture from './__fixtures__/all-elements.md?raw';
import { NoteEditor, markdownToEditorJson, editorJsonToMarkdown, type NoteEditorHandle } from './index';
import { editorExtensions, wikilinkTargets, restoreWikilinkTargets } from './markdown';
import { SuggestionMenu } from './SuggestionMenu';

const suggestions = { people: async () => [], notes: async () => [] };
afterEach(cleanup);
const normalize = (s: string) =>
  s
    .split('\n')
    .map((line) => line.trimEnd())
    .join('\n')
    .trimEnd();
function setup(valueMd = '', extra = {}) {
  const ref = createRef<NoteEditorHandle>();
  const onChange = vi.fn();
  const view = render(
    <NoteEditor ref={ref} valueMd={valueMd} onChange={onChange} suggestions={suggestions} variant="note" {...extra} />,
  );
  return { ...view, ref, onChange, input: screen.getByRole('textbox') };
}

describe('Markdown fidelity', () => {
  it('roundtrip_all_elements_fixture_is_byte_identical', () => {
    expect(normalize(editorJsonToMarkdown(markdownToEditorJson(fixture)))).toBe(normalize(fixture));
  });
  it('mention_serializes_as_at_handle', () => {
    expect(
      editorJsonToMarkdown({
        type: 'doc',
        content: [
          {
            type: 'paragraph',
            content: [{ type: 'mention', attrs: { id: 'p1', handle: 'ayse.kaya', label: 'Ayşe Kaya' } }],
          },
        ],
      }),
    ).toBe('@ayse.kaya');
    expect(markdownToEditorJson('@ayse.kaya').content?.[0].content?.[0].type).toBe('mention');
  });
  it('wikilink_serializes_as_double_brackets_and_reports_targets_in_order', () => {
    const json = restoreWikilinkTargets(markdownToEditorJson('[[One]] [[Two]] [[One]]'), [
      { title: 'One', noteId: '1' },
    ]);
    expect(editorJsonToMarkdown(json)).toBe('[[One]] [[Two]] [[One]]');
    expect(wikilinkTargets(json)).toEqual([
      { title: 'One', noteId: '1' },
      { title: 'Two', noteId: null },
      { title: 'One', noteId: '1' },
    ]);
  });
  it('keeps_code_literal_and_does_not_parse_email_or_escaped_syntax', () => {
    const json = markdownToEditorJson('`@ayse #topic [[One]]` hello@example.com \\@ayse \\#tag');
    expect(wikilinkTargets(json)).toEqual([]);
    expect(JSON.stringify(json)).not.toContain('"type":"mention"');
  });
  it('parses_Turkish_handles_and_hashtags', () => {
    const json = markdownToEditorJson('@ışık #İşler');
    expect(json.content?.[0].content?.[0].type).toBe('mention');
    expect(JSON.stringify(json)).toContain('hashtag');
    expect(editorJsonToMarkdown(json)).toBe('@ışık #İşler');
  });
});

describe('NoteEditor', () => {
  it('initial_targets_restore_note_ids', () => {
    const { container, ref, onChange } = setup('[[Same]] [[same]]', {
      initialWikilinkTargets: [{ title: 'SAME', noteId: 'saved' }],
    });
    expect(
      Array.from(container.querySelectorAll('[data-type="wikilink"]')).map((el) => el.getAttribute('data-note-id')),
    ).toEqual(['saved', 'saved']);
    act(() => ref.current?.insertText('text'));
    expect(onChange.mock.lastCall?.[1].wikilinkTargets).toEqual([
      { title: 'Same', noteId: 'saved' },
      { title: 'same', noteId: 'saved' },
    ]);
  });
  it('large_paste_inserts_as_text', () => {
    const { input, onChange } = setup();
    const text = '<script>hello</script> ' + 'İıŞşĞğÜüÖöÇç'.repeat(417);
    fireEvent.paste(input, { clipboardData: { getData: (type: string) => (type === 'text/plain' ? text : '') } });
    expect(input.textContent).toBe(text);
    expect(input.querySelector('script')).toBeNull();
    expect(onChange).toHaveBeenCalledTimes(1);
  });
  it('cmd_enter_calls_on_submit', () => {
    const onSubmit = vi.fn();
    const { input } = setup('', { onSubmit });
    fireEvent.keyDown(input, { key: 'Enter', metaKey: true });
    expect(onSubmit).toHaveBeenCalledOnce();
    fireEvent.keyDown(input, { key: 'Enter', metaKey: true, isComposing: true });
    expect(onSubmit).toHaveBeenCalledOnce();
  });
  it('find_counts_matches', () => {
    const { ref, container } = setup('İşler işler **İŞLER** elsewhere');
    act(() => expect(ref.current?.find('isler')).toBe(3));
    expect(container.querySelectorAll('.editor-find-match')).toHaveLength(3);
    act(() => ref.current?.clearFind());
    expect(container.querySelectorAll('.editor-find-match')).toHaveLength(0);
  });
  it('insertText_is_literal_and_preserves_newlines', () => {
    const { ref, input } = setup();
    act(() => ref.current?.insertText('<b>plain</b>\nsecond'));
    expect(input.querySelector('b')).toBeNull();
    expect(input.textContent).toContain('<b>plain</b>');
    expect(input.querySelectorAll('p')).toHaveLength(2);
  });
  it('readonly_rejects_insertion', () => {
    const { ref, input, onChange } = setup('Read only', { editable: false });
    act(() => ref.current?.insertText('bad'));
    expect(input.textContent).toBe('Read only');
    expect(onChange).not.toHaveBeenCalled();
  });
  it('echoed_value_does_not_reset_selection', () => {
    const { ref, input, rerender, onChange } = setup('Hello');
    act(() => ref.current?.insertText('X'));
    const md = onChange.mock.lastCall![0];
    const selection = window.getSelection()?.anchorOffset;
    rerender(<NoteEditor ref={ref} valueMd={md} onChange={onChange} suggestions={suggestions} variant="note" />);
    expect(input.textContent).toBe('XHello');
    expect(window.getSelection()?.anchorOffset).toBe(selection);
  });
  it('DOM_snapshot_exposes_accessible_capture_editor', () => {
    const { input, container } = setup('', { variant: 'capture', placeholder: 'Write or dictate a thought…' });
    expect(input.getAttribute('aria-multiline')).toBe('true');
    expect(container.querySelector('.note-editor--capture')).not.toBeNull();
    expect(input.outerHTML).toContain('Write or dictate a thought…');
    expect({
      role: input.getAttribute('role'),
      label: input.getAttribute('aria-label'),
      multiline: input.getAttribute('aria-multiline'),
      placeholder: input.querySelector('p')?.getAttribute('data-placeholder'),
    }).toMatchInlineSnapshot(`
      {
        "label": "Write or dictate a thought…",
        "multiline": "true",
        "placeholder": "Write or dictate a thought…",
        "role": "textbox",
      }
    `);
  });
});

it('duplicate_titles_show_dates_in_suggestions', () => {
  const command = vi.fn();
  render(
    <SuggestionMenu
      items={[
        { id: '1', title: 'Same', updatedAt: 1700000000000 },
        { id: '2', title: 'same', updatedAt: 1710000000000 },
      ]}
      command={command}
    />,
  );
  expect(screen.getAllByRole('option')).toHaveLength(2);
  expect(document.querySelectorAll('time')).toHaveLength(2);
  fireEvent.mouseDown(screen.getAllByRole('option')[1]);
  expect(command).toHaveBeenCalledWith(expect.objectContaining({ id: '2' }));
});

it('typed_wikilinks_are_recognized_without_rebuilding_document', () => {
  const editor = new Editor({ extensions: editorExtensions(), content: markdownToEditorJson('Before ') });
  editor.commands.setTextSelection(8);
  editor.commands.insertContent({ type: 'text', text: '[[Same]]' });
  expect(wikilinkTargets(editor.getJSON())).toEqual([{ title: 'Same', noteId: null }]);
  expect(editor.state.selection.from).toBe(9);
  editor.destroy();
});

it('composition_does_not_replace_the_active_IME_text', async () => {
  const editor = new Editor({ extensions: editorExtensions(), content: markdownToEditorJson('') });
  fireEvent.compositionStart(editor.view.dom);
  editor.commands.insertContent({ type: 'text', text: '[[İşler]] ' });
  expect(wikilinkTargets(editor.getJSON())).toEqual([]);
  fireEvent.compositionEnd(editor.view.dom);
  await Promise.resolve();
  expect(wikilinkTargets(editor.getJSON())).toEqual([{ title: 'İşler', noteId: null }]);
  editor.destroy();
});

it('restores_category_color_for_resolved_wikilinks', () => {
  const { container } = setup('[[Same]]', {
    initialWikilinkTargets: [{ title: 'Same', noteId: '1', color: 'violet' }],
  });
  expect(container.querySelector('[data-type="wikilink"]')?.getAttribute('data-color')).toBe('violet');
});

it('choosing_a_duplicate_title_repins_all_occurrences', async () => {
  const source = {
    people: async () => [],
    notes: async () => [{ id: 'new', title: 'Same', updatedAt: 1710000000000, color: 'teal' as const }],
  };
  const { ref, onChange, container } = setup('[[Same]] [[same]]', {
    suggestions: source,
    initialWikilinkTargets: [{ title: 'Same', noteId: 'old' }],
  });
  act(() => ref.current?.insertText('[[Sa'));
  const option = await screen.findByRole('option');
  fireEvent.mouseDown(option);
  expect(onChange.mock.lastCall?.[1].wikilinkTargets).toEqual([
    { title: 'Same', noteId: 'new' },
    { title: 'Same', noteId: 'new' },
    { title: 'same', noteId: 'new' },
  ]);
  expect(container.querySelectorAll('[data-color="teal"]')).toHaveLength(3);
});

it('Turkish_person_suggestions_support_keyboard_selection_and_escape', async () => {
  const people = vi.fn(async () => [{ id: 'ayse', name: 'Ayşe Kaya', handle: 'ayse.kaya', color: 'rose' as const }]);
  const { ref, input, onChange } = setup('', { suggestions: { people, notes: async () => [] } });
  act(() => ref.current?.insertText('@Ayş'));
  await screen.findByRole('option');
  expect(people).toHaveBeenCalledWith('ays');
  fireEvent.keyDown(input, { key: 'Enter' });
  expect(onChange.mock.lastCall?.[0]).toBe('@ayse.kaya ');
  expect(input.textContent).toContain('@Ayşe Kaya');
  act(() => ref.current?.insertText('@ay'));
  await screen.findByRole('option');
  fireEvent.keyDown(input, { key: 'Escape' });
  expect(screen.queryByRole('listbox')).toBeNull();
});

it('find_includes_visible_wikilinks_and_mentions', () => {
  const { ref, container } = setup('[[İşler]] @ışık');
  act(() => expect(ref.current?.find('isler')).toBe(1));
  expect(container.querySelector('.editor-wikilink.editor-find-match')).not.toBeNull();
  act(() => expect(ref.current?.find('isik')).toBe(1));
  expect(container.querySelector('.editor-mention.editor-find-match')).not.toBeNull();
});

it('large_note_updates_and_undo_keep_all_existing_content', () => {
  const editor = new Editor({ extensions: editorExtensions(), content: markdownToEditorJson('a'.repeat(50_000)) });
  editor.commands.setTextSelection(25_001);
  editor.commands.insertContent({ type: 'text', text: '[[Link]]' });
  expect(editor.state.doc.textContent).toHaveLength(50_000);
  expect(wikilinkTargets(editor.getJSON())).toEqual([{ title: 'Link', noteId: null }]);
  editor.commands.undo();
  expect(editor.getText()).toBe('a'.repeat(50_000));
  editor.destroy();
});

it.each([
  ['mention', '\\@ayse hello', '@ayse hello'],
  ['hashtag', '\\#pricing hello', '#pricing hello'],
  ['wikilink', '\\[[Not a link]]', '[[Not a link]]'],
])('escaped %s stays literal through unrelated edit, save, and reload', (_kind, markdown, visible) => {
  const editor = new Editor({
    extensions: editorExtensions(),
    content: markdownToEditorJson(`${markdown}\n\nOther paragraph`),
  });
  const assertLiteral = (json: JSONContent) => {
    expect(wikilinkTargets(json)).toEqual([]);
    expect(JSON.stringify(json)).not.toMatch(/"type":"(?:mention|hashtag)"/);
  };
  try {
    assertLiteral(markdownToEditorJson(editorJsonToMarkdown(editor.getJSON())));
    editor.commands.setTextSelection(editor.state.doc.content.size - 1);
    editor.commands.insertContent({ type: 'text', text: '!' });
    assertLiteral(editor.getJSON());
    const saved = editorJsonToMarkdown(editor.getJSON());
    const reloaded = markdownToEditorJson(saved);
    assertLiteral(reloaded);
    editor.commands.setContent(reloaded);
    expect(editor.getText()).toBe(`${visible}\n\nOther paragraph!`);
    editor.commands.setTextSelection(editor.state.doc.firstChild!.nodeSize - 1);
    editor.commands.insertContent({ type: 'text', text: '!' });
    assertLiteral(markdownToEditorJson(editorJsonToMarkdown(editor.getJSON())));
    expect(editor.getText()).toBe(`${visible}!\n\nOther paragraph!`);
  } finally {
    editor.destroy();
  }
});

it('insert_wikilink_creates_pinned_node_and_reports_target', () => {
  const { ref, onChange, container } = setup('[[Same]] [[same]] [[Other]]', {
    initialWikilinkTargets: [
      { title: 'Same', noteId: 'old' },
      { title: 'Other', noteId: 'other' },
    ],
  });
  act(() => ref.current?.insertText('Before '));
  onChange.mockClear();
  act(() => ref.current?.insertWikilink({ title: 'Same', noteId: 'chosen', color: 'teal' }));
  expect(onChange).toHaveBeenCalledOnce();
  expect(onChange.mock.lastCall?.[0]).toBe('Before [[Same]] [[Same]] [[same]] [[Other]]');
  expect(onChange.mock.lastCall?.[1].wikilinkTargets).toEqual([
    { title: 'Same', noteId: 'chosen' },
    { title: 'Same', noteId: 'chosen' },
    { title: 'same', noteId: 'chosen' },
    { title: 'Other', noteId: 'other' },
  ]);
  expect(container.querySelectorAll('[data-note-id="chosen"][data-color="teal"]')).toHaveLength(3);
});

it('insert_wikilink_respects_readonly', () => {
  const { ref, onChange, input } = setup('Read only', { editable: false });
  act(() => ref.current?.insertWikilink({ title: 'Same', noteId: 'chosen' }));
  expect(input.textContent).toBe('Read only');
  expect(onChange).not.toHaveBeenCalled();
});

describe('Images', () => {
  // Inserting focuses and scrolls the editor; jsdom ranges have no layout APIs.
  Range.prototype.getClientRects ??= () => [] as unknown as DOMRectList;
  Range.prototype.getBoundingClientRect ??= () => new DOMRect();
  const A = 'attachments/01JFZ8K3M4N5P6Q7R8S9T0V1W2.png';
  const B = 'attachments/01JFZ8K3M4N5P6Q7R8S9T0V1W3.jpg';
  function imageSource(names: string[] = [A, B]) {
    const queue = [...names];
    return {
      save: vi.fn(async () => {
        const next = queue.shift();
        if (!next) throw new Error('Only PNG, JPEG, GIF and WebP images can be added');
        return next;
      }),
      displayUrl: (src: string) => (src === A || src === B ? `blob:${src}` : ''),
    };
  }
  const png = (name = 'shot.png') => new File([new Uint8Array([0x89, 0x50])], name, { type: 'image/png' });
  const clipboard = (files: File[], text = '') => ({ files, items: [], getData: () => text });

  it('keeps image Markdown through a round trip, in paragraphs, lists and inline text', () => {
    for (const md of [
      `Before\n\n![](${A})\n\nAfter`,
      `- item\n\n  ![shot](${A})`,
      `See ![remote](https://example.com/a.png) inline`,
      `![](<https://example.com/with space.png> "A title")`,
    ]) {
      expect(editorJsonToMarkdown(markdownToEditorJson(md))).toBe(md);
    }
    const alt = markdownToEditorJson(`![A \\[v2\\] diagram](${A})`);
    expect(alt.content?.[0]).toMatchObject({
      type: 'paragraph',
      content: [{ type: 'image', attrs: { alt: 'A [v2] diagram', src: A } }],
    });
  });

  it('pasted images are saved and inserted in order with their canonical src', async () => {
    const images = imageSource();
    const { input, onChange } = setup('Start', { images });
    fireEvent.paste(input, { clipboardData: clipboard([png('one.png'), png('two.png')], 'ignored text') });
    await vi.waitFor(() => expect(input.querySelectorAll('.editor-image')).toHaveLength(2));
    expect(images.save).toHaveBeenCalledTimes(2);
    expect([...input.querySelectorAll('.editor-image img')].map((img) => img.getAttribute('src'))).toEqual([
      `blob:${A}`,
      `blob:${B}`,
    ]);
    expect(onChange.mock.lastCall![0]).toContain(`![](${A})![](${B})`);
    expect(input.textContent).not.toContain('ignored text');
  });

  it('dropped images are inserted; editors without image support or read-only ones save nothing', async () => {
    // jsdom has no layout, so ProseMirror can't resolve the drop point; pretend it is the document start.
    vi.spyOn(EditorView.prototype, 'posAtCoords').mockReturnValue({ pos: 0, inside: -1, affinity: 0 });
    const images = imageSource();
    const { input, unmount } = setup('', { images });
    fireEvent.drop(input, { dataTransfer: clipboard([png()]), clientX: 1, clientY: 1 });
    await vi.waitFor(() => expect(input.querySelectorAll('.editor-image')).toHaveLength(1));
    unmount();

    const readonly = imageSource();
    const second = setup('Read only', { images: readonly, editable: false });
    fireEvent.paste(second.input, { clipboardData: clipboard([png()]) });
    fireEvent.drop(second.input, { dataTransfer: clipboard([png()]), clientX: 1, clientY: 1 });
    second.unmount();
    const capture = setup('Capture');
    fireEvent.paste(capture.input, { clipboardData: clipboard([png()]) });
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(readonly.save).not.toHaveBeenCalled();
    expect(capture.input.querySelector('.editor-image')).toBeNull();
  });

  it('a rejected image inserts nothing and the others still land', async () => {
    const images = imageSource([A]);
    const { input } = setup('', { images });
    fireEvent.paste(input, { clipboardData: clipboard([png('ok.png'), png('bad.png')]) });
    await vi.waitFor(() => expect(images.save).toHaveBeenCalledTimes(2));
    await vi.waitFor(() => expect(input.querySelectorAll('.editor-image')).toHaveLength(1));
  });

  it('pasting copied image lines restores the images instead of literal text', () => {
    const { input, onChange } = setup('', { images: imageSource() });
    fireEvent.paste(input, { clipboardData: clipboard([], `![a](${A})\n![b](${B})`) });
    expect(input.querySelectorAll('.editor-image')).toHaveLength(2);
    expect(onChange.mock.lastCall![0]).not.toContain('\\[');
  });

  it('insertImages adds picked images and a missing file shows a placeholder', () => {
    const { ref, input, onChange } = setup('Text', { images: imageSource() });
    act(() => ref.current?.insertImages([A, 'attachments/01JFZ8K3M4N5P6Q7R8S9T0V1W9.gif']));
    const nodes = input.querySelectorAll('.editor-image');
    expect(nodes).toHaveLength(2);
    expect(nodes[1]!.classList.contains('is-missing')).toBe(true);
    expect(nodes[1]!.textContent).toBe('Image not found');
    expect(onChange.mock.lastCall![0]).toContain(`![](${A})`);
  });
});
