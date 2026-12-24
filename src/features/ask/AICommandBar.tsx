import { useEffect, useRef, useState } from 'react';
import { ArrowUp, FileText, Languages, Link2, Sparkles, Square, SquareCheckBig, SquarePen } from 'lucide-react';
import type { AiAction, Id } from '../../data/types';
import { useRepoQuery } from '../../data/query';
import { runNoteActions } from '../../ai/actions/run';
import { ActivityBar, Button } from '../../design';
import { onUiEvent } from '../../app/uiEvents';
import { useKeymap } from '../../app/useKeymap';
import { ShortcutKeys } from '../../app/ShortcutKeys';
import { useAiRuntime } from './AiRuntimeContext';
import { useAiAvailability } from './useAiAvailability';
import { AIResponseCard } from './AIResponseCard';
import './ai.css';

/** `flush` saves the open editor first, so AI reads, diffs and compare-and-sets against the latest text. */
export function AICommandBar({ noteId, flush }: { noteId: Id; flush?: () => Promise<void> }) {
  return <CommandBar key={noteId} noteId={noteId} flush={flush} />;
}
function CommandBar({ noteId, flush }: { noteId: Id; flush?: () => Promise<void> }) {
  const runtime = useAiRuntime(),
    availability = useAiAvailability();
  const { data: note } = useRepoQuery(
    ['ai-note', noteId],
    ['notes', 'note_people', 'note_topics', 'categories', 'projects', 'people', 'topics'],
    (r) => r.notes.get(noteId),
  );
  const history = useRepoQuery(['ai-actions', noteId], ['ai_requests', 'ai_actions'], (r) =>
    r.aiLog.requestsForNote(noteId, 20),
  );
  const [prompt, setPrompt] = useState(''),
    [text, setText] = useState(''),
    [actions, setActions] = useState<AiAction[]>([]);
  const [focused, setFocused] = useState(false),
    [running, setRunning] = useState(false),
    [shown, setShown] = useState(false),
    [error, setError] = useState('');
  const [before, setBefore] = useState({ title: '', bodyMd: '' });
  const input = useRef<HTMLTextAreaElement>(null),
    controller = useRef<AbortController | null>(null);
  const mounted = useRef(true);
  const restored = useRef(false);
  useEffect(() => {
    if (restored.current || !history.data || !note) return;
    restored.current = true;
    // Reopen the last response only when it still has changes waiting for review, so they aren't lost.
    const latest = history.data[0];
    if (latest?.actions.some((action) => action.state === 'proposed')) {
      setText(latest.responseMd ?? '');
      setActions(latest.actions);
      setBefore({ title: note.title, bodyMd: note.bodyMd });
      setShown(true);
    }
  }, [history.data, note]);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      controller.current?.abort();
    };
  }, []);
  const keymap = useKeymap();
  useEffect(() => onUiEvent('basquiat:focus-command', () => input.current?.focus()), []);
  useEffect(() => {
    const stop = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && controller.current) {
        event.preventDefault();
        controller.current.abort();
      }
    };
    document.addEventListener('keydown', stop);
    return () => document.removeEventListener('keydown', stop);
  }, []);
  useEffect(() => {
    if (note?.aiExcluded || note?.deletedAt) controller.current?.abort();
  }, [note?.aiExcluded, note?.deletedAt]);
  const disabled = !note || note.aiExcluded || note.deletedAt !== null || availability !== 'ready';
  async function send(value = prompt) {
    const deps = runtime.deps();
    if (!deps || disabled || controller.current || !value.trim() || !note) return;
    restored.current = true;
    setPrompt('');
    if (input.current) {
      input.current.style.height = '';
      delete input.current.dataset.multiline;
    }
    const abort = new AbortController();
    controller.current = abort;
    setRunning(true);
    setShown(true);
    setError('');
    setText('');
    setActions([]);
    await flush?.().catch(() => {});
    const fresh = (await deps.repos.notes.get(noteId)) ?? note;
    setBefore({ title: fresh.title, bodyMd: fresh.bodyMd });
    try {
      await runNoteActions(
        {
          noteId,
          prompt: value.trim(),
          signal: abort.signal,
          onEvent(event) {
            if (!mounted.current) return;
            if (event.type === 'text') setText((previous) => previous + event.delta);
            if (event.type === 'action') setActions((previous) => [...previous, event.action]);
            if (event.type === 'done') setText(event.responseMd);
            if (event.type === 'error' && !abort.signal.aborted) setError(event.message);
          },
        },
        deps,
      );
    } catch (e) {
      if (mounted.current && !abort.signal.aborted) setError(e instanceof Error ? e.message : 'AI request failed');
    } finally {
      controller.current = null;
      if (mounted.current) setRunning(false);
    }
  }
  return (
    <div className="ai-command mx-auto w-[calc(100%-64px)] max-w-[720px] space-y-2 pb-6">
      {shown && (
        <AIResponseCard
          text={text}
          actions={actions}
          running={running}
          model={runtime.deps()?.models.smart ?? 'AI'}
          before={before}
          onActions={setActions}
          beforeChange={flush}
          onClose={() => setShown(false)}
        />
      )}
      {error && (
        <div
          role="alert"
          className="flex items-center justify-between rounded-lg border border-line bg-surface px-3 py-2 text-small text-danger-fg"
        >
          <span>AI failed · {error}</span>
          <Button size="sm" onClick={() => void send()}>
            Retry
          </Button>
        </div>
      )}
      {/* No-key/offline notices live in the Summary tab and Ask panel (DESIGN §8.10); the bar just disables. */}
      {note?.aiExcluded && <p className="text-center text-small text-fg-3">Private notes aren't sent to AI</p>}
      {focused && !disabled && !running && (
        <div className="flex gap-2 overflow-x-auto pb-1">
          {(
            [
              ['Summarize', FileText],
              ['Extract tasks', SquareCheckBig],
              ['Find related', Link2],
              ['Rewrite clearer', SquarePen],
              [note?.aiLanguage === 'tr' ? 'Translate to English' : 'Translate to Turkish', Languages],
            ] as const
          ).map(([value, Icon]) => (
            <Button
              key={value}
              size="sm"
              variant="subtle"
              icon={<Icon size={14} strokeWidth={1.75} />}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => void send(value)}
            >
              {value}
            </Button>
          ))}
        </div>
      )}
      <div className="ai-composer relative flex min-h-[52px] items-center gap-3 overflow-hidden rounded-pill border border-line bg-surface py-1.5 pl-4 pr-1.5 shadow-e2">
        {running && (
          <div className="absolute inset-x-3 top-0">
            <ActivityBar />
          </div>
        )}
        <Sparkles size={18} strokeWidth={1.75} className="shrink-0 text-fg" />
        <textarea
          ref={input}
          aria-label="AI command"
          placeholder="Ask AI to edit, organize, or act on this note…"
          disabled={disabled}
          rows={1}
          value={prompt}
          onChange={(event) => {
            setPrompt(event.target.value);
            event.target.style.height = 'auto';
            event.target.style.height = `${Math.min(event.target.scrollHeight, 120)}px`;
            // The pill only becomes a rounded card once the text wraps past one line (DESIGN §6.7).
            event.target.dataset.multiline = String(event.target.scrollHeight > 40);
          }}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          onKeyDown={(event) => {
            if (event.key === 'Enter' && !event.shiftKey) {
              event.preventDefault();
              void send();
            }
          }}
          className="max-h-[120px] min-w-0 flex-1 resize-none bg-transparent py-2 text-body-lg outline-none placeholder:text-fg-3 disabled:cursor-not-allowed"
        />
        {!prompt && <ShortcutKeys value={keymap['ai-command']} />}
        <button
          type="button"
          aria-label={running ? 'Stop AI' : 'Send AI command'}
          disabled={!running && (disabled || !prompt.trim())}
          onClick={() => (running ? controller.current?.abort() : void send())}
          className="ds-control ds-obsidian flex size-10 shrink-0 items-center justify-center rounded-full disabled:bg-pressed disabled:text-fg-4"
        >
          {running ? <Square size={16} strokeWidth={1.75} /> : <ArrowUp size={18} strokeWidth={1.75} />}
        </button>
      </div>
    </div>
  );
}
