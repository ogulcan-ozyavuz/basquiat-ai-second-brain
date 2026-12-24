import { useState, type ReactNode } from 'react';
import Markdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { MarkdownLink } from '../../app/MarkdownLink';
import { Copy, FilePlus2, Sparkles, SquareCheckBig, UserRound } from 'lucide-react';
import { useNavigate } from 'react-router';
import type { ChatMessage, Citation } from '../../data/types';
import { useRepos } from '../../data/query';
import { Button, toast } from '../../design';
import { formatRelative } from '../../lib/dates';
import { CitationChip } from './CitationChip';
function markers(value: ReactNode, citations: Citation[]): ReactNode {
  if (typeof value === 'string')
    return value.split(/(\[\d+\])/).map((part, index) => {
      const match = /^\[(\d+)\]$/.exec(part);
      const number = Number(match?.[1]);
      const citation = citations[number - 1];
      return citation ? <CitationChip key={index} citation={citation} number={number} inline /> : part;
    });
  if (Array.isArray(value)) return value.map((child, index) => <span key={index}>{markers(child, citations)}</span>);
  return value;
}
export function ChatMessageView({ message, question = '' }: { message: ChatMessage; question?: string }) {
  const repos = useRepos(),
    navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const ai = message.role === 'assistant';
  async function perform(action: 'copy' | 'save') {
    setBusy(true);
    try {
      if (action === 'copy') {
        await navigator.clipboard.writeText(message.contentMd);
        toast({ message: 'Answer copied' });
      } else {
        const note = await repos.notes.create({
          title: question.slice(0, 100),
          bodyMd: `## Question\n\n${question}\n\n## Answer\n\n${message.contentMd}`,
          source: 'ai',
          enqueueClassify: true,
        });
        toast({
          message: 'Answer saved as note',
          action: { label: 'Open', onAction: () => navigate(`/note/${note.id}`) },
        });
      }
    } catch (e) {
      toast({ message: e instanceof Error ? e.message : 'Could not complete action', tone: 'warning' });
    } finally {
      setBusy(false);
    }
  }
  return (
    <article className="flex gap-3 py-4">
      <span
        className={`flex size-7 shrink-0 items-center justify-center rounded-full ${ai ? 'bg-ink text-fg-inverse' : 'bg-subtle text-fg-2'}`}
      >
        {ai ? <Sparkles size={14} strokeWidth={1.75} /> : <UserRound size={14} strokeWidth={1.75} />}
      </span>
      <div className="min-w-0 flex-1">
        <header className="mb-2 flex flex-wrap items-center gap-2">
          <h3 className="text-heading">{ai ? 'Basquiat AI' : 'You'}</h3>
          <time className="rounded-pill bg-subtle px-2 py-0.5 text-caption text-fg-3">
            {formatRelative(message.createdAt, Date.now())}
          </time>
        </header>
        <div className={`ai-markdown ${ai ? 'text-body-lg' : 'text-body'}`}>
          <Markdown
            remarkPlugins={[remarkGfm]}
            components={{
              a: MarkdownLink,
              p: ({ children }) => <p>{markers(children, message.citations)}</p>,
              li: ({ children }) => <li>{markers(children, message.citations)}</li>,
            }}
          >
            {message.contentMd}
          </Markdown>
        </div>
        {ai && (
          <>
            <div className="mt-3 flex flex-wrap gap-2">
              {message.citations.map((citation, index) => (
                <CitationChip key={`${citation.kind}:${citation.id}`} citation={citation} number={index + 1} />
              ))}
            </div>
            {!!message.toolTrace?.length && (
              <details className="mt-3 text-small text-fg-3">
                <summary className="cursor-pointer">
                  Read {message.citations.length} {message.citations.length === 1 ? 'source' : 'sources'}
                </summary>
                <ul className="mt-1 space-y-1">
                  {message.toolTrace.map((step, index) => (
                    <li key={index}>{step.summary}</li>
                  ))}
                </ul>
              </details>
            )}
            <div className="mt-3 flex flex-wrap gap-1">
              <Button
                variant="subtle"
                size="sm"
                disabled={busy}
                icon={<Copy size={13} strokeWidth={1.75} />}
                onClick={() => void perform('copy')}
              >
                Copy
              </Button>
              <Button
                variant="subtle"
                size="sm"
                disabled={busy}
                icon={<FilePlus2 size={13} strokeWidth={1.75} />}
                onClick={() => void perform('save')}
              >
                Save as note
              </Button>
              <Button
                variant="subtle"
                size="sm"
                icon={<SquareCheckBig size={13} strokeWidth={1.75} />}
                onClick={() =>
                  navigate(`/tasks?taskDraft=${encodeURIComponent(question || message.contentMd.slice(0, 160))}`)
                }
              >
                Create task
              </Button>
            </div>
          </>
        )}
      </div>
    </article>
  );
}
