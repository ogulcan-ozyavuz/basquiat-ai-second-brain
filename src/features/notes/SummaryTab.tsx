import { FileText, Lightbulb, Link2, ListChecks, RefreshCw } from 'lucide-react';
import { Link } from 'react-router';
import { useRepoQuery, useRepos } from '../../data/query';
import type { NoteDetail } from '../../data/types';
import { Button, SectionCard, toast } from '../../design';
import { AvailabilityNotice } from '../ask/AvailabilityNotice';
import { useAiAvailability } from '../ask/useAiAvailability';
export function SummaryTab({ note }: { note: NoteDetail }) {
  const repos = useRepos();
  const availability = useAiAvailability();
  const links = useRepoQuery(
    ['note-links', note.id],
    ['note_links', 'notes', 'categories', 'projects', 'note_people', 'people'],
    (r) => r.links.forNote(note.id),
  );
  async function reorganize() {
    try {
      await repos.jobs.enqueue('classify', note.id);
      toast({ message: 'Queued for organization' });
    } catch {
      toast({ message: 'Could not queue this note', tone: 'warning' });
    }
  }
  return (
    <div className="space-y-3">
      <AvailabilityNotice availability={availability} message="Add an Anthropic API key to get summaries." />
      {!note.aiExcluded && availability === 'ready' && (
        <div className="flex justify-end">
          <Button
            size="sm"
            variant="ghost"
            icon={<RefreshCw size={14} strokeWidth={1.75} />}
            disabled={note.aiStatus === 'queued' || note.aiStatus === 'running'}
            onClick={() => void reorganize()}
          >
            Re-organize
          </Button>
        </div>
      )}
      <SectionCard
        title="Summary"
        icon={<FileText size={12} strokeWidth={1.75} />}
        clamp={!!note.aiSummary && note.aiSummary.length > 500}
      >
        <p className="whitespace-pre-wrap">
          {note.aiSummary ??
            (note.aiExcluded
              ? 'This note is private from AI.'
              : 'Your summary will appear after AI organizes this note.')}
        </p>
      </SectionCard>
      <SectionCard title="Key points" icon={<ListChecks size={12} strokeWidth={1.75} />}>
        {note.aiKeyPoints.length ? (
          <ul className="space-y-1.5">
            {note.aiKeyPoints.map((point, index) => (
              <li key={index}>{point}</li>
            ))}
          </ul>
        ) : (
          <p className="text-fg-3">No key points yet.</p>
        )}
      </SectionCard>
      {note.aiInsight && (
        <SectionCard title="AI insight" icon={<Lightbulb size={12} strokeWidth={1.75} />}>
          <p className="whitespace-pre-wrap">{note.aiInsight}</p>
        </SectionCard>
      )}
      <SectionCard title="Related" icon={<Link2 size={12} strokeWidth={1.75} />}>
        {links.data?.aiRelated.length ? (
          <ul className="space-y-2">
            {links.data.aiRelated.slice(0, 3).map((link) => (
              <li key={link.noteId}>
                <Link className="ds-control rounded-xs text-label text-fg hover:underline" to={`/note/${link.noteId}`}>
                  {link.title}
                </Link>
                <p className="text-small text-fg-3">{link.reason}</p>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-fg-3">Related notes will appear here.</p>
        )}
      </SectionCard>
    </div>
  );
}
