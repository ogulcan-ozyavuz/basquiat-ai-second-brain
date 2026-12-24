import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { ArrowRight, ShieldOff, Sparkles } from 'lucide-react';
import { useRepoQuery, useRepos } from '../data/query';
import { getPlatform } from '../platform';
import type { CaptureMode } from '../platform/types';
import { ObsidianButton, Kbd } from '../design';
import { parseTask } from '../lib/parseTask';
import { todayIso } from '../lib/dates';
import { useDraft } from './useDraft';
import { NoteMode } from './NoteMode';
import { TaskMode } from './TaskMode';
import { SavedTag } from './SavedTag';
import './capture.css';

export interface CapturePanelProps {
  embedded?: boolean;
  mode?: CaptureMode;
  onClose?(): void;
}

/**
 * AC1.1 instrumentation (PRODUCT §F1): shortcut → focused editor painted, and → first typed input.
 * Read it in the capture window's Web Inspector (debug builds: right-click → Inspect Element → Console).
 */
function logCaptureLatency(at: number, root: HTMLElement | null) {
  requestAnimationFrame(() => console.info(`[capture] shortcut → ready ${Date.now() - at} ms`));
  root?.addEventListener('input', () => console.info(`[capture] shortcut → first input ${Date.now() - at} ms`), {
    once: true,
    capture: true,
  });
}

export function CapturePanel({ embedded = false, mode: initialMode = 'note', onClose }: CapturePanelProps) {
  const repos = useRepos();
  const [mode, setMode] = useState(initialMode);
  const note = useDraft('note');
  const task = useDraft('task');
  const people = useRepoQuery(['capture', 'people'], ['people', 'tasks', 'note_people', 'notes'], (r) =>
    r.people.list(),
  );
  const projects = useRepoQuery(['capture', 'projects'], ['projects', 'notes', 'tasks'], (r) => r.projects.list());
  const [saved, setSaved] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [closing, setClosing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const saving = useRef(false);
  const session = useRef(0);
  const dismissing = useRef(false);
  const timer = useRef<number | undefined>(undefined);
  const panel = useRef<HTMLDivElement>(null);
  const parsed = parseTask(
    task.draft.text,
    { today: todayIso(), people: people.data ?? [], projects: projects.data ?? [] },
    { ignore: task.draft.ignored },
  );
  const assigneeId = parsed.assignee?.kind === 'person' ? parsed.assignee.personId : null;
  const person = people.data?.find((person) => person.id === assigneeId);
  const ready = note.ready && task.ready;
  useEffect(() => {
    setMode(initialMode);
  }, [initialMode]);
  useEffect(
    () => () => {
      session.current++;
      window.clearTimeout(timer.current);
    },
    [],
  );
  function focusInput() {
    const input = panel.current?.querySelector<HTMLElement>('input, [contenteditable="true"]');
    input?.focus();
    if (input instanceof HTMLInputElement) input.setSelectionRange(input.value.length, input.value.length);
    else if (input) {
      const range = document.createRange();
      range.selectNodeContents(input);
      range.collapse(false);
      const selection = window.getSelection();
      selection?.removeAllRanges();
      selection?.addRange(range);
    }
  }
  useLayoutEffect(() => {
    focusInput();
  }, [mode]);
  useLayoutEffect(() => {
    if (
      ready &&
      !(mode === 'note' ? note.edited : task.edited) &&
      panel.current?.contains(document.activeElement) &&
      document.activeElement?.matches('input, [contenteditable="true"]')
    )
      focusInput();
  }, [ready]);
  useEffect(() => {
    if (embedded) return;
    let stopped = false;
    let dispose: (() => void) | undefined;
    void getPlatform()
      .events.listen('capture://open', ({ mode: next, at }) => {
        session.current++;
        dismissing.current = false;
        window.clearTimeout(timer.current);
        flushSync(() => {
          setMode(next);
          setSaved(null);
          setClosing(false);
          setError(null);
        });
        focusInput();
        if (at) logCaptureLatency(at, panel.current);
      })
      .then((unlisten) => {
        if (stopped) unlisten();
        else dispose = unlisten;
      });
    return () => {
      stopped = true;
      dispose?.();
    };
  }, [embedded]);
  async function hide(restoreFocus = true) {
    if (dismissing.current) return;
    dismissing.current = true;
    const owner = ++session.current;
    window.clearTimeout(timer.current);
    try {
      await Promise.all([note.flush(), task.flush()]);
      if (session.current !== owner) return;
      setClosing(true);
      timer.current = window.setTimeout(() => {
        if (session.current !== owner) return;
        if (embedded) onClose?.();
        else
          void getPlatform()
            .capture.hide({ restoreFocus })
            .catch(() => {
              if (session.current === owner) {
                dismissing.current = false;
                setClosing(false);
                setError('Could not hide capture');
              }
            });
      }, 160);
    } catch {
      if (session.current === owner) {
        dismissing.current = false;
        setError('Could not save draft. Your text is still here.');
      }
    }
  }
  const dismissOnBlur = useRef(hide);
  dismissOnBlur.current = hide;
  useEffect(() => {
    const blur = () => {
      void dismissOnBlur.current(false);
    };
    window.addEventListener('blur', blur);
    return () => window.removeEventListener('blur', blur);
  }, []);
  async function save() {
    if (saving.current || !ready || closing) return;
    if (mode === 'note' && !note.draft.text.trim()) {
      setError('Write a thought first');
      return;
    }
    if (mode === 'task' && !parsed.title) {
      setError('Add a task title');
      return;
    }
    saving.current = true;
    setBusy(true);
    setError(null);
    const owner = session.current;
    const submitted = mode === 'note' ? note : task;
    const revision = submitted.draft;
    let committed = false;
    try {
      if (mode === 'note') {
        await repos.notes.create({
          title: '',
          bodyMd: revision.text,
          source: 'capture',
          aiExcluded: !!revision.private,
          enqueueClassify: !revision.private,
        });
      } else {
        await repos.tasks.create({
          title: parsed.title,
          assigneeId,
          dueDate: parsed.dueDate,
          projectId: parsed.projectId,
          priority: parsed.priority,
          status: 'todo',
          createdVia: 'capture',
        });
      }
      committed = true;
      if (session.current !== owner) {
        saving.current = false;
        setBusy(false);
        return;
      }
      const cleared = await submitted.clear(revision);
      saving.current = false;
      setBusy(false);
      if (session.current !== owner || !cleared) return;
      setSaved(mode === 'note' ? 'Saved' : person ? `Added to ${person.name}'s tasks` : 'Added to My tasks');
      timer.current = window.setTimeout(() => {
        if (session.current === owner) void hide();
      }, 450);
    } catch (cause) {
      saving.current = false;
      setBusy(false);
      if (session.current !== owner) return;
      setError(
        committed
          ? 'Saved, but the draft could not be cleared. Close capture before continuing.'
          : cause instanceof Error
            ? cause.message
            : 'Could not save. Your draft is safe.',
      );
    }
  }
  function switchMode(next: CaptureMode) {
    if (!busy) {
      setMode(next);
      setError(null);
    }
  }
  return (
    <div
      className={`capture-stage ${embedded ? 'capture-stage-embedded' : ''}`}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !busy) void hide();
      }}
    >
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-label="Quick Capture"
        aria-busy={busy}
        className={`capture-panel ${closing ? 'capture-exit' : ''}`}
        onKeyDown={(event) => {
          if (event.nativeEvent.isComposing || event.defaultPrevented) return;
          if (event.key === 'Escape') {
            event.preventDefault();
            if (!busy) void hide();
          } else if (event.key === 'Tab' && !event.shiftKey) {
            event.preventDefault();
            switchMode(mode === 'note' ? 'task' : 'note');
          } else if (event.key === 'Tab' && event.shiftKey) {
            const focusable = panel.current?.querySelectorAll<HTMLElement>(
              'button:not(:disabled), input:not(:disabled), [contenteditable="true"]',
            );
            if (focusable?.length && document.activeElement === focusable[0]) {
              event.preventDefault();
              focusable[focusable.length - 1].focus();
            }
          } else if (event.metaKey && event.key.toLowerCase() === 'l' && event.shiftKey) {
            event.preventDefault();
            if (!busy) note.update({ private: !note.draft.private });
          } else if (event.metaKey && event.key === 'Enter') {
            event.preventDefault();
            void save();
          }
        }}
      >
        <div className={saved ? 'capture-content capture-content-saved' : 'capture-content'}>
          <header className="flex items-center justify-between">
            <div
              role="tablist"
              aria-label="Capture mode"
              className="flex h-8 items-center rounded-pill bg-glass-track p-0.5 shadow-inset-track"
            >
              {(['note', 'task'] as const).map((value) => (
                <button
                  key={value}
                  type="button"
                  role="tab"
                  aria-selected={mode === value}
                  disabled={busy}
                  className={`h-7 rounded-pill px-4 text-label ${mode === value ? 'bg-white/85 text-fg shadow-e1' : 'text-fg-3'}`}
                  onClick={() => switchMode(value)}
                  onKeyDown={(event) => {
                    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
                      event.preventDefault();
                      switchMode(value === 'note' ? 'task' : 'note');
                    }
                  }}
                >
                  {value === 'note' ? 'Note' : 'Task'}
                </button>
              ))}
            </div>
            <button aria-label="Close capture" type="button" disabled={busy} onClick={() => void hide()}>
              <Kbd className="border-glass-edge bg-white/60">esc</Kbd>
            </button>
          </header>
          {mode === 'note' ? (
            <NoteMode
              text={note.draft.text}
              onChange={(text) => note.update({ text })}
              onSave={() => void save()}
              disabled={!!saved}
            />
          ) : (
            <TaskMode
              text={task.draft.text}
              parsed={parsed}
              people={people.data ?? []}
              projects={projects.data ?? []}
              disabled={!!saved}
              onChange={(text) => task.update({ text })}
              onRemove={(kind) => task.update({ ignored: [...(task.draft.ignored ?? []), kind] })}
              onPerson={() => people.refetch()}
              onSave={() => void save()}
              onError={setError}
            />
          )}
          {(error || note.error || task.error) && (
            <p role="alert" className="mb-3 text-caption text-danger-fg">
              {error || note.error || task.error}
            </p>
          )}
          <footer className="flex items-center justify-between gap-3">
            {mode === 'note' ? (
              <div className="flex items-center gap-2.5">
                <span className="flex items-center gap-1.5 text-caption text-fg-3">
                  <Sparkles size={14} strokeWidth={1.75} />
                  {note.draft.private ? 'Private · not sent to AI' : 'AI will title and file this'}
                </span>
                <button
                  type="button"
                  aria-pressed={!!note.draft.private}
                  disabled={busy}
                  onClick={() => note.update({ private: !note.draft.private })}
                  className={`inline-flex items-center gap-1 rounded-pill px-2 py-1 text-caption ${note.draft.private ? 'bg-ink text-white' : 'bg-glass-track text-fg-3'}`}
                >
                  <ShieldOff size={14} strokeWidth={1.75} />
                  Private
                </button>
              </div>
            ) : (
              <span className="inline-flex items-center gap-1.5 text-caption text-fg-3">
                <ArrowRight size={14} strokeWidth={1.75} />
                {person ? `Goes to Team board · ${person.name}` : 'Goes to My tasks'}
              </span>
            )}
            <ObsidianButton disabled={!ready} loading={busy} onClick={() => void save()}>
              {mode === 'note' ? 'Save' : 'Add task'}
              <Kbd inverse>{mode === 'note' ? '⌘ ↵' : '↵'}</Kbd>
            </ObsidianButton>
          </footer>
        </div>
        {saved && <SavedTag label={saved} />}
      </div>
    </div>
  );
}
