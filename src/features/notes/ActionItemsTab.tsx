import { useState } from 'react';
import { Link } from 'react-router';
import { X, ListChecks } from 'lucide-react';
import { useRepoQuery, useRepos } from '../../data/query';
import { Button, Chip, IconButton, ObsidianButton, SectionCard, toast } from '../../design';
export function ActionItemsTab({ noteId }: { noteId: string }) {
  const repos = useRepos();
  const [busy, setBusy] = useState<string | null>(null);
  const items = useRepoQuery(['action-items', noteId], ['action_items'], (r) => r.actionItems.listForNote(noteId));
  const people = useRepoQuery(['people'], ['people', 'notes', 'tasks', 'note_people'], (r) => r.people.list());
  async function action(id: string, operation: () => Promise<unknown>) {
    setBusy(id);
    try {
      await operation();
      await items.refetch();
    } catch (error) {
      toast({ message: String(error), tone: 'warning' });
    } finally {
      setBusy(null);
    }
  }
  return (
    <SectionCard title="Action items" icon={<ListChecks size={12} strokeWidth={1.75} />}>
      {items.isPending ? (
        <p role="status">Loading action items…</p>
      ) : items.error ? (
        <p role="alert">Couldn't load action items.</p>
      ) : !items.data?.some((i) => i.state !== 'dismissed') ? (
        <p className="text-fg-3">No action items yet.</p>
      ) : (
        <div className="space-y-3">
          {items.data
            .filter((i) => i.state !== 'dismissed')
            .map((item) => {
              const person = people.data?.find((p) => p.id === item.assigneePersonId);
              return (
                <div key={item.id} className="rounded-lg border border-line bg-surface p-4">
                  <div className="mb-2 text-heading text-fg">{item.title}</div>
                  <div className="flex flex-wrap items-center gap-2">
                    {person && <Chip variant="person">@{person.handle}</Chip>}
                    {item.dueDate && <Chip variant="due">{item.dueDate}</Chip>}
                    {item.state === 'converted' ? (
                      <Link
                        className="ds-control rounded-xs text-label"
                        to={person ? `/team?task=${item.taskId}` : `/tasks?task=${item.taskId}`}
                      >
                        <Chip variant="status" status="done">
                          Task created
                        </Chip>
                      </Link>
                    ) : (
                      <>
                        {person?.isTeamMember ? (
                          <ObsidianButton
                            size="sm"
                            disabled={busy === item.id}
                            onClick={() =>
                              void action(item.id, () => repos.actionItems.convert(item.id, { assigneeId: person.id }))
                            }
                          >
                            Assign to @{person.handle}
                          </ObsidianButton>
                        ) : (
                          <Button
                            size="sm"
                            disabled={busy === item.id}
                            onClick={() =>
                              void action(item.id, () => repos.actionItems.convert(item.id, { assigneeId: null }))
                            }
                          >
                            Add to my tasks
                          </Button>
                        )}
                        <IconButton
                          size={28}
                          variant="ghost"
                          label={`Dismiss ${item.title}`}
                          disabled={busy === item.id}
                          onClick={() => void action(item.id, () => repos.actionItems.dismiss(item.id))}
                        >
                          <X size={14} strokeWidth={1.75} />
                        </IconButton>
                      </>
                    )}
                  </div>
                </div>
              );
            })}
        </div>
      )}
    </SectionCard>
  );
}
