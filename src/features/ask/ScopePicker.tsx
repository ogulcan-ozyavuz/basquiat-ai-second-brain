import { ChevronDown, FolderKanban, Globe, NotebookText, UserRound } from 'lucide-react';
import type { PanelContext } from '../../app/context';
import type { ChatScope } from '../../data/types';
import { useRepoQuery } from '../../data/query';
import { Chip, Menu, type MenuOption } from '../../design';

export const scopeKey = (scope: ChatScope) => (scope.kind === 'all' ? 'all' : `${scope.kind}:${scope.id}`);

/** Ask AI scope chip with a searchable menu (DESIGN §6.10). */
export function ScopePicker({
  context,
  scope,
  onChange,
  disabled,
}: {
  context: PanelContext;
  scope: ChatScope;
  onChange(scope: ChatScope): void;
  disabled?: boolean;
}) {
  const choices = useRepoQuery(['ai-scopes'], ['projects', 'people', 'notes', 'note_people', 'tasks'], async (r) => ({
    projects: await r.projects.list(),
    people: await r.people.list(),
  }));
  const icon = (Icon: typeof Globe) => <Icon size={16} strokeWidth={1.75} />;
  const options: Array<MenuOption & { scope: ChatScope }> = [
    ...(context.kind === 'note'
      ? [
          {
            value: `note:${context.noteId}`,
            label: 'This note',
            icon: icon(NotebookText),
            scope: { kind: 'note', id: context.noteId } as const,
          },
        ]
      : []),
    { value: 'all', label: 'Everything', icon: icon(Globe), scope: { kind: 'all' } },
    ...(choices.data?.projects ?? []).map((project) => ({
      value: `project:${project.id}`,
      label: context.kind === 'note' && context.projectId === project.id ? 'This project' : project.name,
      icon: icon(FolderKanban),
      scope: { kind: 'project', id: project.id } as const,
    })),
    ...(choices.data?.people ?? []).map((person) => ({
      value: `person:${person.id}`,
      label: person.name,
      icon: icon(UserRound),
      scope: { kind: 'person', id: person.id } as const,
    })),
  ];
  const current = options.find((option) => option.value === scopeKey(scope));
  return (
    <div className="flex min-w-0 items-center gap-2 text-small text-fg-3">
      Scope
      <Menu
        searchable
        items={options.map(({ scope: optionScope, ...option }) => ({
          ...option,
          onSelect: () => onChange(optionScope),
        }))}
        trigger={
          <Chip variant="filter" selected aria-label="AI scope" disabled={disabled}>
            <span className="max-w-40 truncate">{current?.label ?? 'Everything'}</span>
            <ChevronDown size={14} strokeWidth={1.75} />
          </Chip>
        }
      />
    </div>
  );
}
