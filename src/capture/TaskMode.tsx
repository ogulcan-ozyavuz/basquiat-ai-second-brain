import { useEffect, useId, useRef, useState } from 'react';
import { Circle } from 'lucide-react';
import { useRepos } from '../data/query';
import type { Person, Project } from '../data/types';
import { normalizeForSearch } from '../lib/normalize';
import type { ParsedTask, TaskTokenKind } from '../lib/parseTask';
import { MentionAutocomplete } from './MentionAutocomplete';
import { ParsedChips } from './ParsedChips';

export function TaskMode({
  text,
  parsed,
  people,
  projects,
  disabled,
  onChange,
  onRemove,
  onPerson,
  onSave,
  onError,
}: {
  text: string;
  parsed: ParsedTask;
  people: Person[];
  projects: Project[];
  disabled: boolean;
  onChange(text: string): void;
  onRemove(kind: TaskTokenKind): void;
  onPerson(): Promise<unknown>;
  onSave(): void;
  onError(message: string): void;
}) {
  const repos = useRepos();
  const input = useRef<HTMLInputElement>(null);
  const highlight = useRef<HTMLDivElement>(null);
  const [cursor, setCursor] = useState(text.length);
  const [dismissed, setDismissed] = useState(false);
  const [active, setActive] = useState(0);
  const [busy, setBusy] = useState(false);
  const id = useId();
  const match = /(?:^|\s)@([\p{L}\p{M}\p{N}_.-]*)$/u.exec(text.slice(0, cursor));
  // An unknown @handle reopens the menu only while the cursor sits on it, so finished tokens don't hide the chips.
  const assigneeToken = parsed.tokens.find((token) => token.kind === 'assignee');
  const unknown =
    parsed.assignee?.kind === 'unknown' && assigneeToken && cursor >= assigneeToken.start && cursor <= assigneeToken.end
      ? parsed.assignee.handle
      : null;
  const query = match?.[1] ?? unknown;
  const options =
    query === null
      ? []
      : people
          .filter(
            (person) =>
              person.isTeamMember &&
              normalizeForSearch(`${person.name} ${person.handle}`)
                .split(' ')
                .some((word) => word.startsWith(normalizeForSearch(query))),
          )
          .slice(0, 6);
  const open = query !== null && !dismissed && (options.length > 0 || !!query);
  const count = options.length + (query ? 1 : 0);
  const personId = parsed.assignee?.kind === 'person' ? parsed.assignee.personId : null;
  useEffect(() => {
    input.current?.focus();
    input.current?.setSelectionRange(text.length, text.length);
  }, []);
  function choose(person: Person) {
    const token = match
      ? { start: cursor - match[1].length - 1, end: cursor }
      : (() => {
          const start = text.indexOf(`@${query}`);
          return { start, end: start + (query?.length ?? 0) + 1 };
        })();
    const next = text.slice(0, token.start) + `@${person.handle} ` + text.slice(token.end).trimStart();
    onChange(next);
    setDismissed(true);
    input.current?.focus();
  }
  async function add() {
    if (!query || busy) return;
    setBusy(true);
    try {
      const person = await repos.people.create({ name: query, isTeamMember: true, createdBy: 'user' });
      await onPerson();
      choose(person);
    } catch (error) {
      onError(error instanceof Error ? error.message : 'Could not add team member');
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="py-5">
      <div className="relative mb-4 flex items-start gap-2.5">
        <Circle size={20} strokeWidth={1.75} className="mt-1 shrink-0 text-fg-3" />
        <div className="relative min-w-0 flex-1">
          <div ref={highlight} aria-hidden="true" className="capture-task-highlight">
            {parsed.tokens.map((token, index) => (
              <span key={`${token.start}-${token.kind}`}>
                {text.slice(index ? parsed.tokens[index - 1].end : 0, token.start)}
                <span className={`capture-token-${token.kind}`}>{token.text}</span>
              </span>
            ))}
            {text.slice(parsed.tokens.at(-1)?.end ?? 0)}
          </div>
          <input
            ref={input}
            aria-label="Task"
            role="combobox"
            aria-autocomplete="list"
            aria-expanded={open}
            aria-controls={open ? id : undefined}
            aria-activedescendant={open ? `${id}-${active}` : undefined}
            value={text}
            disabled={disabled || busy}
            placeholder="Add a task — use @name to assign, fri for a date, !high for priority"
            className="capture-task-input w-full truncate bg-transparent text-[20px]/[28px] font-medium outline-none placeholder:text-body-lg placeholder:font-normal placeholder:text-fg-4"
            onScroll={(event) => {
              if (highlight.current) highlight.current.scrollLeft = event.currentTarget.scrollLeft;
            }}
            onSelect={(event) => setCursor(event.currentTarget.selectionStart ?? text.length)}
            onChange={(event) => {
              onChange(event.target.value);
              setCursor(event.target.selectionStart ?? event.target.value.length);
              setDismissed(false);
              setActive(0);
            }}
            onKeyDown={(event) => {
              if (event.nativeEvent.isComposing) return;
              if (open && ['ArrowDown', 'ArrowUp', 'Enter', 'Escape'].includes(event.key) && !event.metaKey) {
                event.preventDefault();
                event.stopPropagation();
                if (event.key === 'Escape') setDismissed(true);
                else if (event.key === 'ArrowDown') setActive((active + 1) % count);
                else if (event.key === 'ArrowUp') setActive((active + count - 1) % count);
                else if (active < options.length) choose(options[active]);
                else void add();
              } else if (event.key === 'Enter') {
                event.preventDefault();
                event.stopPropagation();
                onSave();
              }
            }}
          />
        </div>
        {open && (
          <MentionAutocomplete
            id={id}
            query={query ?? ''}
            people={options}
            active={active}
            busy={busy}
            onChoose={choose}
            onAdd={() => void add()}
          />
        )}
      </div>
      <ParsedChips
        parsed={parsed}
        person={people.find((person) => person.id === personId)?.name}
        project={projects.find((project) => project.id === parsed.projectId)?.name}
        onRemove={onRemove}
      />
    </div>
  );
}
