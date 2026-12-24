import {
  CalendarDays,
  Clock3,
  Download,
  Lock,
  Mic,
  ShieldOff,
  Sparkles,
  SquarePen,
  Zap,
  ChevronDown,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import { useRepoQuery, useRepos } from '../../data/query';
import type { NoteDetail } from '../../data/types';
import { Avatar, Chip, Menu, toast, identityVar } from '../../design';
import { formatTime } from '../../lib/dates';
import './notes.css';
export function NoteHeader({
  note,
  title,
  onTitleChange,
  onBlur,
  onBodyFocus,
}: {
  note: NoteDetail;
  title: string;
  onTitleChange: (title: string) => void;
  onBlur: () => void;
  onBodyFocus: () => void;
}) {
  const repos = useRepos();
  const navigate = useNavigate();
  const categories = useRepoQuery(['categories'], ['categories', 'notes'], (r) => r.categories.list());
  const projects = useRepoQuery(['projects'], ['projects', 'notes'], (r) => r.projects.list());
  const category = categories.data?.find((c) => c.id === note.categoryId);
  const project = projects.data?.find((p) => p.id === note.projectId);
  const wispr = note.sourceDetail === 'wispr';
  const dictation = useRepoQuery(['dictation-source', note.id], ['wispr_imports'], (r) =>
    wispr ? r.dictations.sourceFor(note.id) : Promise.resolve(null),
  );
  const previous = useRef(note.aiStatus);
  const [glow, setGlow] = useState(false);
  useEffect(() => {
    if (previous.current !== 'done' && note.aiStatus === 'done') {
      setGlow(true);
      const timer = window.setTimeout(() => setGlow(false), 1200);
      previous.current = note.aiStatus;
      return () => window.clearTimeout(timer);
    }
    previous.current = note.aiStatus;
  }, [note.aiStatus]);
  const mutate = (operation: Promise<unknown>) => {
    void operation.catch((error) => toast({ message: String(error), tone: 'warning' }));
  };
  const Icon = wispr ? Mic : { capture: Zap, editor: SquarePen, ai: Sparkles, import: Download }[note.source];
  return (
    <header className="mb-6 border-b border-line-subtle pb-5">
      {/* §6.3: the title box hugs its text (wrapping when long) so the AI ✦ sits right after the title. */}
      <div className="mb-4 flex items-start gap-2">
        <div className="notes-title-grow text-display" data-value={title || 'Untitled note'}>
          <textarea
            aria-label="Note title"
            rows={1}
            cols={1}
            className={`ds-control rounded-xs border-0 bg-transparent p-0 outline-none ${note.titleSource === 'ai' ? 'text-fg-3' : 'text-fg'}`}
            value={title}
            placeholder="Untitled note"
            onChange={(e) => onTitleChange(e.target.value.replace(/\s*\n\s*/g, ' '))}
            onBlur={onBlur}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                onBlur();
                onBodyFocus();
              }
            }}
          />
        </div>
        {note.titleSource === 'ai' && title && (
          <Sparkles size={16} strokeWidth={1.75} className="mt-3 shrink-0 text-fg-3" aria-label="Title written by AI" />
        )}
      </div>
      <div className="mb-3 flex flex-wrap items-center gap-y-2 text-small text-fg-3">
        <span className="flex items-center gap-2 pr-3">
          <span className="notes-meta-tile">
            <CalendarDays size={14} strokeWidth={1.75} />
          </span>
          {new Date(note.createdAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
        </span>
        <span className="flex items-center gap-2 border-l border-line px-3">
          <span className="notes-meta-tile">
            <Clock3 size={14} strokeWidth={1.75} />
          </span>
          <span className="font-mono">{formatTime(note.createdAt)}</span>
        </span>
        <span className="flex items-center gap-2 border-l border-line px-3">
          <span className="notes-meta-tile">
            <Icon size={14} strokeWidth={1.75} />
          </span>
          {wispr
            ? ['Dictation', dictation.data?.appName].filter(Boolean).join(' · ')
            : note.source === 'capture'
              ? 'Quick capture'
              : note.source === 'ai'
                ? 'AI'
                : note.source === 'import'
                  ? 'Import'
                  : 'Editor'}
        </span>
        {note.aiExcluded && (
          <span className="flex items-center gap-1">
            <ShieldOff size={14} strokeWidth={1.75} />
            Private
          </span>
        )}
      </div>
      {note.people.length > 0 && (
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <span className="w-12 text-small text-fg-3">People</span>
          {note.people.map((p) => (
            <Chip
              key={p.id}
              variant="person"
              leading={<Avatar name={p.name} color={p.color} size={20} />}
              onClick={() => navigate(`/person/${p.id}`)}
            >
              {p.name}
            </Chip>
          ))}
        </div>
      )}
      <div className={`flex flex-wrap items-center gap-2 rounded-md ${glow ? 'notes-filing-glow' : ''}`}>
        <span className="w-12 text-small text-fg-3">Filed</span>
        <Menu
          searchable
          trigger={
            <button
              className="notes-filing-chip ds-control group"
              aria-label={`Category: ${category?.name ?? 'Uncategorized'}`}
            >
              <span
                className="size-2 rounded-pill"
                style={{ background: category ? identityVar(category.color) : 'var(--color-fg-4)' }}
              />
              {category?.name ?? 'Uncategorized'}
              {note.categorySource === 'user' && (
                <Lock className="hidden group-hover:block" size={12} strokeWidth={1.75} />
              )}
              <ChevronDown size={12} strokeWidth={1.75} />
            </button>
          }
          items={[
            { value: '', label: 'Uncategorized' },
            ...(categories.data ?? []).map((c) => ({
              value: c.id,
              label: c.name,
              icon: <span className="size-2 rounded-pill" style={{ background: identityVar(c.color) }} />,
            })),
          ]}
          onSelect={(id) => mutate(repos.notes.setFiling(note.id, { categoryId: id || null }, 'user'))}
          onCreate={(name) => {
            if (name.trim())
              mutate(
                repos.categories
                  .create({ name: name.trim(), createdBy: 'user' })
                  .then((c) => repos.notes.setFiling(note.id, { categoryId: c.id }, 'user')),
              );
          }}
        />
        <Menu
          searchable
          trigger={
            <button
              className="notes-filing-chip ds-control group"
              aria-label={`Project: ${project?.name ?? 'No project'}`}
            >
              <span
                className="size-2 rounded-pill"
                style={{ background: project ? identityVar(project.color) : 'var(--color-fg-4)' }}
              />
              {project?.name ?? 'No project'}
              {note.projectSource === 'user' && (
                <Lock className="hidden group-hover:block" size={12} strokeWidth={1.75} />
              )}
              <ChevronDown size={12} strokeWidth={1.75} />
            </button>
          }
          items={[
            { value: '', label: 'No project' },
            ...(projects.data ?? []).map((p) => ({ value: p.id, label: p.name })),
          ]}
          onSelect={(id) => mutate(repos.notes.setFiling(note.id, { projectId: id || null }, 'user'))}
        />
        {!note.aiExcluded &&
          (['pending', 'queued', 'running'].includes(note.aiStatus) ? (
            <Chip variant="ai" className="notes-shimmer">
              Organizing…
            </Chip>
          ) : note.aiStatus === 'failed' ? (
            <Chip
              variant="status"
              status="blocked"
              title={`Couldn't organize this note: ${note.aiError ?? 'Unknown error'}. Retry or file it yourself.`}
              onClick={() => mutate(repos.jobs.enqueue('classify', note.id))}
            >
              AI failed · Retry
            </Chip>
          ) : (
            (note.categorySource === 'ai' || note.projectSource === 'ai') && (
              <Chip variant="ai" title="Filed by AI · click a chip to change">
                AI
              </Chip>
            )
          ))}
      </div>
    </header>
  );
}
