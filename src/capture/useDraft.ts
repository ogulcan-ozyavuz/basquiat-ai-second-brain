import { useCallback, useEffect, useRef, useState } from 'react';
import { useRepos } from '../data/query';
import { onBeforeQuit } from '../app/beforeQuit';
import type { CaptureMode } from '../platform/types';
import type { TaskTokenKind } from '../lib/parseTask';

export interface CaptureDraft {
  text: string;
  private?: boolean;
  ignored?: TaskTokenKind[];
}
export function useDraft(mode: CaptureMode) {
  const { settings } = useRepos();
  const key = `capture.draft.${mode}`;
  const [draft, setDraft] = useState<CaptureDraft>({ text: '' });
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const current = useRef(draft);
  const dirty = useRef(false);
  const edited = useRef(false);
  const hydrated = useRef(false);
  const loading = useRef<Promise<void>>(Promise.resolve());
  const timer = useRef<number | undefined>(undefined);
  const queue = useRef(Promise.resolve());
  const flush = useCallback((): Promise<void> => {
    window.clearTimeout(timer.current);
    timer.current = undefined;
    if (!hydrated.current && dirty.current) return loading.current.then(() => flush());
    if (!dirty.current) return queue.current;
    dirty.current = false;
    const value = current.current;
    const write = queue.current
      .catch(() => {})
      .then(() => (value.text ? settings.set(key, value) : settings.delete(key)));
    queue.current = write;
    void write.then(
      () => setError(null),
      () => {
        dirty.current = true;
        setError('Could not save draft. Your text is still here.');
      },
    );
    return write;
  }, [settings, key]);
  useEffect(() => {
    let alive = true;
    loading.current = settings.get<CaptureDraft | string>(key, { text: '' }).then(
      (value) => {
        if (!hydrated.current) {
          const restored = typeof value === 'string' ? { text: value } : value;
          current.current = edited.current
            ? { ...restored, ...current.current, text: restored.text + current.current.text }
            : restored;
          hydrated.current = true;
        }
        if (alive) {
          setDraft(current.current);
          setReady(true);
        }
      },
      (error) => {
        if (alive) setError('Could not restore draft. Your new text is still here.');
        throw error;
      },
    );
    void loading.current.catch(() => {});
    const persist = () => {
      void flush().catch(() => {});
    };
    window.addEventListener('pagehide', persist);
    window.addEventListener('blur', persist);
    const offQuit = onBeforeQuit(() => flush());
    return () => {
      alive = false;
      window.removeEventListener('pagehide', persist);
      window.removeEventListener('blur', persist);
      offQuit();
      persist();
    };
  }, [settings, key, flush]);
  const update = useCallback(
    (patch: Partial<CaptureDraft>) => {
      current.current = { ...current.current, ...patch };
      dirty.current = true;
      edited.current = true;
      setDraft(current.current);
      if (timer.current === undefined)
        timer.current = window.setTimeout(() => {
          void flush().catch(() => {});
        }, 300);
    },
    [flush],
  );
  const clear = useCallback(
    async (submitted: CaptureDraft) => {
      if (current.current !== submitted) return false;
      update({ text: '', private: false, ignored: [] });
      const cleared = current.current;
      await flush();
      return current.current === cleared;
    },
    [update, flush],
  );
  return { draft, ready, edited: edited.current, error, update, flush, clear };
}
