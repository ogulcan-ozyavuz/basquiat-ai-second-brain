import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useParams, useSearchParams } from 'react-router';
import { Search, SquarePen, X } from 'lucide-react';
import { emitUiEvent, onUiEvent } from '../../app/uiEvents';
import { shortcutLabel } from '../../app/keymap';
import { useKeymap } from '../../app/useKeymap';
import { useRepoQuery, useRepos } from '../../data/query';
import type { NoteDetail, PaletteKey } from '../../data/types';
import { Button, IconButton, toast } from '../../design';
import { attachmentName, attachmentSrc } from '../../lib/attachments';
import { getPlatform } from '../../platform';
import { NoteEditor, type EditorImageSource, type EditorSuggestionSource, type NoteEditorHandle } from '../editor';
import { AICommandBar } from '../ask/AICommandBar';
import { NoteHeader } from './NoteHeader';
import { NoteTabs } from './NoteTabs';
import { SummaryTab } from './SummaryTab';
import { ActionItemsTab } from './ActionItemsTab';
import { NoteMenu } from './NoteMenu';
import { useNoteAutosave } from './useNoteAutosave';

export function NotePage() {
  const { id = '' } = useParams();
  const note = useRepoQuery(['note', id], ['notes', 'people', 'note_people', 'topics', 'note_topics'], (r) =>
    r.notes.get(id),
  );
  const targets = useRepoQuery(['note-wikilinks', id], ['note_links', 'notes', 'categories'], async (r) => {
    const [links, categories] = await Promise.all([r.links.wikilinkTargets(id), r.categories.list()]);
    const colors = new Map(categories.map((c) => [c.id, c.color]));
    return links.map((link) => ({ title: link.title, noteId: link.noteId, color: colors.get(link.categoryId ?? '') }));
  });
  if (note.isPending || targets.isPending)
    return (
      <p className="p-8 text-body text-fg-3" role="status">
        Loading note…
      </p>
    );
  // Only a failed first load replaces the editor; a failed background refetch keeps the open note editable.
  if ((note.error && !note.data) || (targets.error && !targets.data))
    return (
      <p className="p-8 text-body text-fg-3" role="alert">
        Couldn't load note.{' '}
        <Button
          onClick={() => {
            void note.refetch();
            void targets.refetch();
          }}
        >
          Retry
        </Button>
      </p>
    );
  if (!note.data || note.data.deletedAt !== null)
    return <p className="p-8 text-body text-fg-3">This note isn't available.</p>;
  return <OpenNote key={id} note={note.data} initialTargets={targets.data ?? []} />;
}

function OpenNote({
  note,
  initialTargets,
}: {
  note: NoteDetail;
  initialTargets: Array<{ title: string; noteId: string | null; color?: PaletteKey }>;
}) {
  const repos = useRepos();
  const [params] = useSearchParams();
  const editor = useRef<NoteEditorHandle>(null);
  const save = useNoteAutosave(note, repos);
  const [tab, setTab] = useState('note');
  const keymap = useKeymap();
  const [finding, setFinding] = useState(false);
  const [query, setQuery] = useState('');
  const [matches, setMatches] = useState(0);
  const commandBar = useRef<HTMLDivElement>(null);
  const [commandHeight, setCommandHeight] = useState(120);
  useEffect(() => {
    const element = commandBar.current;
    if (!element) return;
    const observer = new ResizeObserver(() => setCommandHeight(element.getBoundingClientRect().height));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  const items = useRepoQuery(['action-items', note.id], ['action_items'], (r) => r.actionItems.listForNote(note.id));
  const flush = useCallback(() => {
    void save.flush().catch(() => {});
  }, [save.flush]);
  const suggestions = useMemo<EditorSuggestionSource>(
    () => ({
      people: (query) => repos.people.search(query),
      notes: async (query) => {
        const matches = await repos.notes.findByTitlePrefix(query);
        const [notes, categories] = await Promise.all([
          repos.notes.getMany(matches.map((n) => n.id)),
          repos.categories.list(),
        ]);
        const colorByCategory = new Map(categories.map((c) => [c.id, c.color]));
        const colorByNote = new Map(notes.map((n) => [n.id, colorByCategory.get(n.categoryId ?? '')]));
        return matches.map((n) => ({ ...n, color: colorByNote.get(n.id) }));
      },
    }),
    [repos],
  );
  const images = useMemo<EditorImageSource>(() => {
    const platform = getPlatform();
    return {
      save: async (file) => attachmentSrc(await platform.attachments.save(new Uint8Array(await file.arrayBuffer()))),
      displayUrl: (src) => {
        const name = attachmentName(src);
        return name ? platform.attachments.displayUrl(name) : src;
      },
    };
  }, []);
  const insertImage = useCallback(() => {
    setTab('note');
    void getPlatform()
      .attachments.pick()
      .then((names) => editor.current?.insertImages(names.map(attachmentSrc)))
      .catch((error) => toast({ message: error instanceof Error ? error.message : String(error), tone: 'warning' }));
  }, []);
  useEffect(() => {
    if (params.get('focus') === 'title') document.querySelector<HTMLInputElement>('[aria-label="Note title"]')?.focus();
  }, [params]);
  useEffect(() => {
    // "Find in note" shortcut (rebindable in Settings › Shortcuts) arrives from the shell as a UI event.
    const stopFind = onUiEvent('basquiat:find', () => {
      setTab('note');
      setFinding(true);
    });
    const stopInsert = onUiEvent('basquiat:insert-link', (detail) => {
      if (detail.noteId !== note.id || !detail.title) return;
      setTab('note');
      requestAnimationFrame(() => {
        editor.current?.insertWikilink({ title: detail.title, noteId: detail.targetNoteId });
        editor.current?.focus();
      });
    });
    return () => {
      stopFind();
      stopInsert();
    };
  }, [note.id]);
  useEffect(() => {
    emitUiEvent('basquiat:save-status', { noteId: note.id, status: save.status === 'error' ? 'idle' : save.status });
    return () => emitUiEvent('basquiat:save-status', { noteId: note.id, status: 'idle' });
  }, [note.id, save.status]);
  return (
    <div className="relative flex h-full min-h-0 flex-col">
      <div className="flex-1 overflow-auto px-8 pt-7" style={{ paddingBottom: commandHeight + 24 }}>
        {save.status === 'error' && (
          <p role="alert" className="mb-2 text-small text-fg-2">
            Couldn't save note.{' '}
            <Button size="sm" onClick={flush}>
              Retry
            </Button>
          </p>
        )}
        <NoteHeader
          note={note}
          title={save.draft.title}
          onTitleChange={(title) => save.change({ title })}
          onBlur={flush}
          onBodyFocus={() => {
            setTab('note');
            requestAnimationFrame(() => editor.current?.focus());
          }}
        />
        <NoteTabs
          value={tab}
          onValueChange={(value) => {
            flush();
            setTab(value);
          }}
          count={items.data?.filter((i) => i.state === 'open').length ?? 0}
          tools={
            <div className="flex items-center">
              <IconButton
                label="Find in note"
                shortcut={shortcutLabel(keymap.find)}
                variant="ghost"
                size={32}
                onClick={() => {
                  setTab('note');
                  setFinding(true);
                }}
              >
                <Search size={16} strokeWidth={1.75} />
              </IconButton>
              <IconButton
                label="Focus editor"
                variant="ghost"
                size={32}
                onClick={() => {
                  setTab('note');
                  requestAnimationFrame(() => editor.current?.focus());
                }}
              >
                <SquarePen size={16} strokeWidth={1.75} />
              </IconButton>
              <NoteMenu note={note} flush={save.flush} onInsertImage={insertImage} />
            </div>
          }
        >
          {finding && tab === 'note' && (
            <div className="mb-2 flex items-center gap-2 rounded-md bg-subtle p-2">
              <input
                autoFocus
                aria-label="Find in note"
                className="ds-control min-w-0 flex-1 rounded-xs bg-surface px-2 py-1 text-body"
                value={query}
                onChange={(event) => {
                  setQuery(event.target.value);
                  setMatches(editor.current?.find(event.target.value) ?? 0);
                }}
              />
              <span className="text-small text-fg-3">{matches} matches</span>
              <IconButton
                label="Close find"
                size={28}
                onClick={() => {
                  setFinding(false);
                  editor.current?.clearFind();
                }}
              >
                <X size={14} strokeWidth={1.75} />
              </IconButton>
            </div>
          )}
          <div hidden={tab !== 'note'}>
            <NoteEditor
              ref={editor}
              variant="note"
              valueMd={save.draft.bodyMd}
              suggestions={suggestions}
              initialWikilinkTargets={initialTargets}
              onBlur={flush}
              images={images}
              onChange={(bodyMd, meta) => save.change({ bodyMd, wikilinkTargets: meta.wikilinkTargets })}
            />
          </div>
          {tab === 'summary' && <SummaryTab note={note} />}
          {tab === 'tasks' && <ActionItemsTab noteId={note.id} />}
        </NoteTabs>
      </div>
      <div ref={commandBar} className="absolute right-0 bottom-0 left-0 z-10">
        <AICommandBar noteId={note.id} flush={save.flush} />
      </div>
    </div>
  );
}
