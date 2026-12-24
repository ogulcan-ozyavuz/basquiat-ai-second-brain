import { useCallback, useEffect, useRef, useState } from 'react';
import { NoteConflictError, type NotesRepo, type Repos } from '../../data/repos/types';
import type { Note } from '../../data/types';
import { toast } from '../../design';
import { onBeforeQuit } from '../../app/beforeQuit';
type Patch = Parameters<NotesRepo['update']>[1];
export function useNoteAutosave(note: Note, repos: Pick<Repos, 'notes' | 'versions'>) {
  const [draft, setDraft] = useState({ title: note.title, bodyMd: note.bodyMd });
  const [status, setStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const local = useRef(draft);
  // Hash of the stored version this editor's text is based on. Saves are compare-and-set against it, so an
  // AI edit or another window's write in between is never silently overwritten.
  const base = useRef(note.contentHash);
  const pending = useRef<Patch>({});
  const running = useRef<Promise<void> | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const mounted = useRef(true);
  const savedTimer = useRef<number | undefined>(undefined);
  const save = useCallback(
    async (patch: Patch) => {
      try {
        base.current = (await repos.notes.update(note.id, patch, { expectedContentHash: base.current })).contentHash;
      } catch (error) {
        if (!(error instanceof NoteConflictError)) throw error;
        // The note changed underneath (AI action, capture window). Keep the stored version in history, then
        // write only the fields typed here on top of it: an AI title change survives a body edit and vice versa.
        await repos.versions.snapshot(note.id, 'hourly');
        const stored = await repos.notes.get(note.id);
        if (!stored) throw error;
        base.current = (
          await repos.notes.update(note.id, patch, { expectedContentHash: stored.contentHash })
        ).contentHash;
        toast({
          message: 'This note changed while you were typing. Your text was kept; the other version is in history.',
          tone: 'warning',
        });
      }
    },
    [note.id, repos],
  );
  const flush = useCallback((): Promise<void> => {
    clearTimeout(timer.current);
    if (running.current) return running.current.then(() => (Object.keys(pending.current).length ? flush() : undefined));
    if (!Object.keys(pending.current).length) return Promise.resolve();
    const patch = pending.current;
    pending.current = {};
    const slow = window.setTimeout(() => {
      if (mounted.current) setStatus('saving');
    }, 400);
    const operation = save(patch)
      .then(() => {
        if (mounted.current) {
          setStatus('saved');
          clearTimeout(savedTimer.current);
          savedTimer.current = window.setTimeout(() => {
            if (mounted.current) setStatus('idle');
          }, 1200);
        }
      })
      .catch((error) => {
        pending.current = { ...patch, ...pending.current };
        if (mounted.current) setStatus('error');
        toast({
          message: `Couldn't save note: ${error instanceof Error ? error.message : 'Unknown error'}`,
          tone: 'warning',
          action: {
            label: 'Retry',
            onAction: () => {
              void flush().catch(() => {});
            },
          },
        });
        throw error;
      })
      .finally(() => {
        clearTimeout(slow);
        running.current = null;
      });
    running.current = operation;
    return operation.then(() => (Object.keys(pending.current).length ? flush() : undefined));
  }, [save]);
  const change = useCallback(
    (patch: Patch) => {
      pending.current = { ...pending.current, ...patch };
      local.current = { title: patch.title ?? local.current.title, bodyMd: patch.bodyMd ?? local.current.bodyMd };
      setDraft(local.current);
      setStatus('idle');
      clearTimeout(timer.current);
      timer.current = window.setTimeout(() => {
        void flush().catch(() => {});
      }, 600);
    },
    [flush],
  );
  useEffect(() => {
    // Adopt remote changes only while nothing local is unsaved; the new base follows the adopted text.
    if (!running.current && !Object.keys(pending.current).length) {
      local.current = { title: note.title, bodyMd: note.bodyMd };
      base.current = note.contentHash;
      setDraft(local.current);
    }
  }, [note.title, note.bodyMd, note.contentHash]);
  useEffect(() => {
    mounted.current = true;
    const flushNow = () => {
      void flush().catch(() => {});
    };
    window.addEventListener('blur', flushNow);
    window.addEventListener('pagehide', flushNow);
    document.addEventListener('visibilitychange', flushNow);
    const offQuit = onBeforeQuit(() => flush());
    return () => {
      mounted.current = false;
      flushNow();
      offQuit();
      clearTimeout(savedTimer.current);
      window.removeEventListener('blur', flushNow);
      window.removeEventListener('pagehide', flushNow);
      document.removeEventListener('visibilitychange', flushNow);
    };
  }, [flush]);
  return { draft, change, flush, status };
}
