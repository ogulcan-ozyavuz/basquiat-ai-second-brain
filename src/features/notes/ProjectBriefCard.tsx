import { useState } from 'react';
import ReactMarkdown from 'react-markdown';
import { markdownComponents } from '../../app/MarkdownLink';
import { RefreshCw, Sparkles } from 'lucide-react';
import type { Project } from '../../data/types';
import { useRepos } from '../../data/query';
import { IconButton, SectionCard, toast } from '../../design';
import { formatRelative } from '../../lib/dates';
export function ProjectBriefCard({ project }: { project: Project }) {
  const repos = useRepos();
  const [busy, setBusy] = useState(false);
  async function regenerate() {
    setBusy(true);
    try {
      await repos.jobs.enqueue('project_brief', project.id);
      toast({ message: 'Project brief queued' });
    } catch (error) {
      toast({ message: String(error), tone: 'warning' });
    } finally {
      setBusy(false);
    }
  }
  return (
    <SectionCard
      title="Project brief"
      icon={<Sparkles size={12} strokeWidth={1.75} />}
      meta={
        project.briefUpdatedAt ? `Updated ${formatRelative(project.briefUpdatedAt, Date.now()).toLowerCase()}` : 'AI'
      }
      action={
        <IconButton
          size={28}
          variant="ghost"
          label="Regenerate project brief"
          disabled={busy}
          onClick={() => void regenerate()}
        >
          <RefreshCw size={14} strokeWidth={1.75} />
        </IconButton>
      }
      clamp={!!project.briefMd && project.briefMd.length > 600}
    >
      {project.briefMd ? (
        <ReactMarkdown components={markdownComponents}>{project.briefMd}</ReactMarkdown>
      ) : (
        <p className="text-fg-3">A living summary of this project. Regenerate to bring its notes together.</p>
      )}
    </SectionCard>
  );
}
