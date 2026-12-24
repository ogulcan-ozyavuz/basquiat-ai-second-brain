import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ArrowUp, Sparkles, Square } from 'lucide-react';
import Markdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { markdownComponents } from '../../app/MarkdownLink';
import { useQueryClient } from '@tanstack/react-query';
import type { PanelContext } from '../../app/context';
import type { ChatScope } from '../../data/types';
import { useRepoQuery, useRepos } from '../../data/query';
import { runAsk } from '../../ai/ask/run';
import { ActivityBar, Button, Spinner } from '../../design';
import { useAiRuntime } from './AiRuntimeContext';
import { useAiAvailability } from './useAiAvailability';
import { AvailabilityNotice } from './AvailabilityNotice';
import { ScopePicker, scopeKey } from './ScopePicker';
import { ChatMessageView } from './ChatMessageView';
import './ai.css';

export function AskAIPanel({ context }: { context: PanelContext }) {
  // Default scope (F8): the open note's project; on a person/project page, that person/project; else everything.
  const initial: ChatScope =
    context.kind === 'note'
      ? context.projectId
        ? { kind: 'project', id: context.projectId }
        : { kind: 'all' }
      : context.filter.personId
        ? { kind: 'person', id: context.filter.personId }
        : context.filter.projectId
          ? { kind: 'project', id: context.filter.projectId }
          : { kind: 'all' };
  return (
    <AskPanel
      key={context.kind === 'note' ? `${context.noteId}:${context.projectId}` : JSON.stringify(context.filter)}
      context={context}
      initial={initial}
    />
  );
}
function AskPanel({ context, initial }: { context: PanelContext; initial: ChatScope }) {
  const repos = useRepos(),
    runtime = useAiRuntime(),
    availability = useAiAvailability();
  const queryClient = useQueryClient();
  const [scope, setScope] = useState(initial),
    [threadId, setThreadId] = useState<string | null>(null);
  const [question, setQuestion] = useState(''),
    [stream, setStream] = useState(''),
    [progress, setProgress] = useState(''),
    [error, setError] = useState('');
  const [running, setRunning] = useState(false),
    [fresh, setFresh] = useState(false);
  const controller = useRef<AbortController | null>(null),
    input = useRef<HTMLTextAreaElement>(null),
    end = useRef<HTMLDivElement>(null),
    mounted = useRef(true);
  // Size from state, not the change event, so clearing after send shrinks it back to the pill (§6.10).
  useLayoutEffect(() => {
    const el = input.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 128)}px`;
    el.dataset.multiline = String(el.scrollHeight > 40);
  }, [question]);
  const threads = useRepoQuery(['ai-threads', scopeKey(scope)], ['chat_threads'], (r) => r.chat.threads(scope, 20));
  const activeId = threadId ?? (!fresh ? threads.data?.[0]?.id : undefined);
  const messages = useRepoQuery(['ai-messages', activeId], ['chat_messages', 'notes', 'tasks'], (r) =>
    activeId ? r.chat.messages(activeId) : Promise.resolve([]),
  );
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      controller.current?.abort();
    };
  }, []);
  useEffect(() => {
    end.current?.scrollIntoView?.({ block: 'nearest' });
  }, [stream, messages.data?.length]);
  useEffect(() => {
    const focus = () => input.current?.focus();
    const key = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.shiftKey && event.key.toLowerCase() === 'j') {
        event.preventDefault();
        focus();
      }
      if (event.key === 'Escape' && controller.current) {
        event.preventDefault();
        controller.current.abort();
      }
    };
    document.addEventListener('keydown', key);
    window.addEventListener('basquiat:focus-ask', focus);
    return () => {
      document.removeEventListener('keydown', key);
      window.removeEventListener('basquiat:focus-ask', focus);
    };
  }, []);
  async function send() {
    const deps = runtime.deps(),
      value = question.trim();
    if (!deps || availability !== 'ready' || !value || controller.current) return;
    const abort = new AbortController();
    controller.current = abort;
    setRunning(true);
    setError('');
    setStream('');
    setProgress('Searching your notes…');
    try {
      const thread = activeId ?? (await repos.chat.createThread(scope, value.slice(0, 80))).id;
      if (!mounted.current || abort.signal.aborted) return;
      setThreadId(thread);
      setFresh(false);
      await runAsk(
        {
          threadId: thread,
          scope,
          question: value,
          signal: abort.signal,
          onEvent(event) {
            if (!mounted.current) return;
            if (event.type === 'text') {
              setStream((previous) => previous + event.delta);
              setProgress('');
            }
            if (event.type === 'tool')
              setProgress(
                (
                  {
                    search_notes: 'Searching notes…',
                    get_notes: 'Reading notes…',
                    list_tasks: 'Reading tasks…',
                    project_overview: 'Reading project timeline…',
                    list_entities: 'Finding related entities…',
                  } as Record<string, string>
                )[event.tool] ?? event.summary,
              );
          },
        },
        deps,
      );
      if (mounted.current) {
        setQuestion('');
        queryClient.setQueryData(['ai-messages', thread], await repos.chat.messages(thread));
        await threads.refetch();
      }
    } catch (e) {
      if (mounted.current && !abort.signal.aborted) setError(e instanceof Error ? e.message : 'AI request failed');
    } finally {
      controller.current = null;
      if (mounted.current) {
        setRunning(false);
        setProgress('');
        setStream('');
      }
    }
  }
  return (
    <section aria-label="Ask AI" className="flex h-full min-h-0 flex-col bg-surface">
      <header className="space-y-2 border-b border-line-subtle p-4">
        <div className="flex items-center justify-between gap-2">
          <ScopePicker
            context={context}
            scope={scope}
            disabled={running}
            onChange={(next) => {
              setScope(next);
              setThreadId(null);
              setFresh(false);
              setError('');
            }}
          />
          <Button
            size="sm"
            variant="ghost"
            disabled={running}
            onClick={() => {
              setThreadId(null);
              setFresh(true);
              setError('');
            }}
          >
            New chat
          </Button>
        </div>
        {!!threads.data?.length && (
          <select
            aria-label="Chat history"
            disabled={running}
            className="ds-control w-full rounded-md bg-transparent text-small text-fg-3"
            value={activeId ?? ''}
            onChange={(event) => {
              setThreadId(event.target.value || null);
              setFresh(!event.target.value);
              setError('');
            }}
          >
            <option value="">New conversation</option>
            {threads.data.map((thread) => (
              <option key={thread.id} value={thread.id}>
                {thread.title}
              </option>
            ))}
          </select>
        )}
      </header>
      <div className="min-h-0 flex-1 overflow-auto px-4">
        <div className="pt-3">
          <AvailabilityNotice availability={availability} />
        </div>
        {!messages.data?.length && !running && (
          <div className="py-12 text-center">
            <Sparkles size={24} strokeWidth={1.75} className="mx-auto mb-3 text-fg-3" />
            <h3 className="text-heading">Find the thread in your notes</h3>
            <p className="mt-2 text-body text-fg-3">Ask a question. Every answer stays grounded in your sources.</p>
            <Button
              className="mt-4"
              size="sm"
              variant="subtle"
              onClick={() => {
                setQuestion('What did we decide about Nuvio pricing?');
                input.current?.focus();
              }}
            >
              What did we decide about pricing?
            </Button>
          </div>
        )}
        <div className="divide-y divide-line-subtle">
          {messages.data?.map((message, index, all) => (
            <ChatMessageView key={message.id} message={message} question={all[index - 1]?.contentMd ?? ''} />
          ))}
        </div>
        {running && (
          <div className="space-y-3 py-4">
            <div className="flex items-center gap-2 text-heading">
              <Sparkles size={14} strokeWidth={1.75} />
              Basquiat AI
            </div>
            {progress && (
              <p role="status" className="flex items-center gap-2 text-small text-fg-3">
                <Spinner />
                {progress}
              </p>
            )}
            <div className="ai-markdown text-body-lg">
              <Markdown remarkPlugins={[remarkGfm]} components={markdownComponents}>
                {stream.replace(/\[\[cite:[^\]]*(?:\]\])?/g, '')}
              </Markdown>
              <span aria-label="Streaming" className="ai-caret ml-0.5 inline-block h-4 w-0.5 bg-ink" />
            </div>
          </div>
        )}
        {(error || messages.error || threads.error) && (
          <div role="alert" className="py-3 text-small text-danger-fg">
            AI failed · {error || 'Could not load conversation'}
            <Button
              size="sm"
              variant="ghost"
              onClick={() => (error ? void send() : void Promise.all([messages.refetch(), threads.refetch()]))}
            >
              Retry
            </Button>
          </div>
        )}
        <div ref={end} />
      </div>
      <div className="border-t border-line-subtle p-4">
        <div className="ai-composer relative flex min-h-[48px] items-center gap-2 overflow-hidden rounded-pill border border-line bg-surface py-1.5 pl-4 pr-1.5 shadow-e1">
          {running && (
            <div className="absolute inset-x-3 top-0">
              <ActivityBar />
            </div>
          )}
          <textarea
            ref={input}
            aria-label="Ask about your notes"
            placeholder="Ask about your notes…"
            value={question}
            onChange={(event) => setQuestion(event.target.value)}
            disabled={availability !== 'ready'}
            rows={1}
            className="max-h-32 min-w-0 flex-1 resize-none bg-transparent py-2 text-body outline-none placeholder:text-fg-3"
            onKeyDown={(event) => {
              if (event.key === 'Enter' && !event.shiftKey) {
                event.preventDefault();
                void send();
              }
            }}
          />
          <button
            type="button"
            aria-label={running ? 'Stop answer' : 'Send question'}
            disabled={!running && (availability !== 'ready' || !question.trim())}
            onClick={() => (running ? controller.current?.abort() : void send())}
            className="ds-control ds-obsidian flex size-9 shrink-0 items-center justify-center rounded-full disabled:bg-pressed disabled:text-fg-4"
          >
            {running ? <Square size={14} strokeWidth={1.75} /> : <ArrowUp size={16} strokeWidth={1.75} />}
          </button>
        </div>
      </div>
    </section>
  );
}
