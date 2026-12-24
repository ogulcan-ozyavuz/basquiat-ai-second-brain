import { useState } from 'react';
import Markdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { markdownComponents } from '../../app/MarkdownLink';
import { Sparkles, X } from 'lucide-react';
import type { AiAction } from '../../data/types';
import { applyProposedAction, rejectProposedAction } from '../../ai/actions/run';
import { undoAction } from '../../ai/actions/undo';
import { Button, IconButton, ObsidianButton, toast } from '../../design';
import { useRepos } from '../../data/query';
import { ProposedChangeRow } from './ProposedChangeRow';
export function AIResponseCard({
  text,
  actions,
  running,
  model,
  before,
  onActions,
  beforeChange,
  onClose,
}: {
  text: string;
  actions: AiAction[];
  running: boolean;
  model: string;
  before: { title: string; bodyMd: string };
  onActions(actions: AiAction[]): void;
  /** Saves pending editor text first: Apply/Undo then see (and refuse over) the user's latest typing. */
  beforeChange?: () => Promise<void>;
  onClose(): void;
}) {
  const repos = useRepos();
  const [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  async function change(items: AiAction[], operation: 'apply' | 'discard' | 'undo') {
    if (busy) return;
    const deps = { repos };
    setBusy(true);
    setError('');
    try {
      if (operation !== 'discard') await beforeChange?.();
      for (const action of items) {
        if (operation === 'apply') await applyProposedAction(action.id, deps);
        else if (operation === 'discard') await rejectProposedAction(action.id, deps);
        else {
          const result = await undoAction(action.id, deps);
          if (!result.ok) throw new Error(result.reason);
        }
      }
    } catch (e) {
      const message = e instanceof Error ? e.message : 'Could not update this change';
      setError(message);
      toast({ message, tone: 'warning' });
    } finally {
      try {
        const refreshed = await Promise.all(actions.map((action) => deps.repos.aiLog.getAction(action.id)));
        onActions(refreshed.filter((action): action is AiAction => action !== null));
      } catch {
        setError('Could not refresh changes. Reopen this note to try again.');
      }
      setBusy(false);
    }
  }
  const pending = actions.filter((action) => action.state === 'proposed');
  const applied = actions.filter((action) => action.state === 'applied');
  return (
    <section
      aria-label="AI response"
      className="ai-response max-h-[42vh] overflow-auto rounded-xl border border-line bg-surface shadow-e3"
    >
      <header className="sticky top-0 z-10 flex items-center gap-2 border-b border-line-subtle bg-surface px-4 py-3">
        <span className="flex size-6 items-center justify-center rounded-full bg-ink text-fg-inverse">
          <Sparkles size={14} strokeWidth={1.75} />
        </span>
        <h2 className="text-heading">AI</h2>
        <span className="min-w-0 flex-1 truncate text-small text-fg-3">
          {model}
          {running ? ' · Working…' : ''}
        </span>
        <IconButton label="Close AI response" size={28} variant="ghost" disabled={running || busy} onClick={onClose}>
          <X size={14} strokeWidth={1.75} />
        </IconButton>
      </header>
      <div className="space-y-3 p-4">
        <div className="ai-markdown text-body-lg">
          <Markdown remarkPlugins={[remarkGfm]} components={markdownComponents}>
            {text}
          </Markdown>
          {running && <span aria-label="Streaming" className="ai-caret inline-block h-4 w-0.5 bg-ink" />}
        </div>
        {actions.map((action) => (
          <ProposedChangeRow
            key={action.id}
            action={action}
            before={before}
            busy={busy || running}
            onApply={() => void change([action], 'apply')}
            onDiscard={() => void change([action], 'discard')}
            onUndo={() => void change([action], 'undo')}
          />
        ))}
        {error && (
          <p role="alert" className="text-small text-danger-fg">
            {error}
          </p>
        )}
      </div>
      {(pending.length > 0 || applied.length > 0) && (
        <footer className="flex justify-end gap-2 border-t border-line-subtle p-3">
          {applied.length > 0 && (
            <Button
              size="sm"
              variant="ghost"
              disabled={busy || running}
              onClick={() => void change([...applied].reverse(), 'undo')}
            >
              Undo all
            </Button>
          )}
          {pending.length > 0 && (
            <>
              <Button size="sm" disabled={busy || running} onClick={() => void change(pending, 'discard')}>
                Discard all
              </Button>
              <ObsidianButton size="sm" disabled={busy || running} onClick={() => void change(pending, 'apply')}>
                Apply all
              </ObsidianButton>
            </>
          )}
        </footer>
      )}
    </section>
  );
}
