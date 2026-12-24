import { useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import { Ellipsis } from 'lucide-react';
import { useRepoQuery, useRepos } from '../../data/query';
import { Button, Chip, Dialog, Menu, ObsidianButton, toast } from '../../design';
import { EntityColor, EntityField } from './EntityFields';
import { NotesTimelinePage } from './NotesTimelinePage';
import { ProjectBriefCard } from './ProjectBriefCard';
export function ProjectPage() {
  const { id = '' } = useParams();
  const repos = useRepos();
  const navigate = useNavigate();
  const [merging, setMerging] = useState(false);
  const [target, setTarget] = useState('');
  const [busy, setBusy] = useState(false);
  const project = useRepoQuery(['project', id], ['projects'], (r) => r.projects.get(id));
  const projects = useRepoQuery(['projects', 'all'], ['projects', 'notes'], (r) => r.projects.list({ status: 'all' }));
  async function merge() {
    if (!target) return;
    setBusy(true);
    try {
      await repos.projects.merge(id, target);
      setMerging(false);
      navigate(`/project/${target}`);
    } catch (error) {
      toast({ message: String(error), tone: 'warning' });
    } finally {
      setBusy(false);
    }
  }
  if (project.isPending)
    return (
      <p role="status" className="p-8 text-body text-fg-3">
        Loading project…
      </p>
    );
  if (!project.data)
    return <p className="p-8 text-body text-fg-3">{project.error ? "Couldn't load project." : 'Project not found.'}</p>;
  const p = project.data;
  return (
    <>
      <NotesTimelinePage
        key={id}
        scope={`project:${id}`}
        baseFilter={{ projectId: id }}
        personDistribution
        header={
          <div className="space-y-3">
            <div className="flex items-center gap-3">
              <EntityField
                key={`name:${id}`}
                label="Project name"
                title
                value={p.name}
                onSave={(name) => repos.projects.update(id, { name })}
              />
              <Chip variant="status" status={p.status === 'active' ? 'in_progress' : 'done'}>
                {p.status === 'active' ? 'Active' : 'Archived'}
              </Chip>
              <Menu
                trigger={
                  <button
                    className="ds-control flex size-8 shrink-0 items-center justify-center rounded-pill hover:bg-hover"
                    aria-label="Project menu"
                  >
                    <Ellipsis size={16} strokeWidth={1.75} />
                  </button>
                }
                items={[
                  {
                    value: 'rename',
                    label: 'Rename',
                    onSelect: () => document.querySelector<HTMLInputElement>('[aria-label="Project name"]')?.focus(),
                  },
                  {
                    value: 'merge',
                    label: 'Merge into…',
                    onSelect: () => {
                      setTarget('');
                      setMerging(true);
                    },
                  },
                  {
                    value: 'archive',
                    label: p.status === 'active' ? 'Archive' : 'Unarchive',
                    onSelect: () => {
                      void repos.projects
                        .update(id, { status: p.status === 'active' ? 'archived' : 'active' })
                        .catch((error) => toast({ message: String(error), tone: 'warning' }));
                    },
                  },
                ]}
              />
            </div>
            <EntityField
              key={`description:${id}`}
              label="Project description"
              value={p.description}
              onSave={(description) => repos.projects.update(id, { description })}
            />
            <div className="flex items-center gap-3">
              <span className="text-small text-fg-3">Aliases</span>
              <EntityField
                key={`aliases:${id}`}
                label="Aliases, separated by commas"
                value={p.aliases.join(', ')}
                onSave={(value) =>
                  repos.projects.update(id, {
                    aliases: value
                      .split(',')
                      .map((alias) => alias.trim())
                      .filter(Boolean),
                  })
                }
              />
            </div>
            <EntityColor
              value={p.color}
              onChange={(color) => {
                void repos.projects
                  .update(id, { color })
                  .catch((error) => toast({ message: String(error), tone: 'warning' }));
              }}
            />
          </div>
        }
      >
        <ProjectBriefCard project={p} />
      </NotesTimelinePage>
      <Dialog
        title={`Merge ${p.name}`}
        description="All notes and tasks move to the selected project. This project's name becomes an alias there."
        open={merging}
        onOpenChange={setMerging}
        footer={
          <>
            <Button onClick={() => setMerging(false)}>Cancel</Button>
            <ObsidianButton disabled={!target || busy} onClick={() => void merge()}>
              Merge projects
            </ObsidianButton>
          </>
        }
      >
        <select
          aria-label="Merge destination"
          className="notes-select ds-control w-full"
          value={target}
          onChange={(event) => setTarget(event.target.value)}
        >
          <option value="">Choose a project</option>
          {projects.data
            ?.filter((other) => other.id !== id)
            .map((other) => (
              <option key={other.id} value={other.id}>
                {other.name}
              </option>
            ))}
        </select>
      </Dialog>
    </>
  );
}
