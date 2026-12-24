import { Plus, UserRound } from 'lucide-react';
import type { Person } from '../data/types';

export function MentionAutocomplete({
  id,
  people,
  query,
  active,
  busy,
  onChoose,
  onAdd,
}: {
  id: string;
  people: Person[];
  query: string;
  active: number;
  busy: boolean;
  onChoose(person: Person): void;
  onAdd(): void;
}) {
  return (
    <div
      id={id}
      role="listbox"
      aria-label="Team members"
      className="absolute left-7 top-full z-20 mt-2 min-w-64 rounded-lg border border-glass-edge bg-glass p-1 shadow-e2 backdrop-blur-xl"
    >
      {people.map((person, index) => (
        <button
          id={`${id}-${index}`}
          role="option"
          aria-selected={active === index}
          type="button"
          key={person.id}
          disabled={busy}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => onChoose(person)}
          className={`flex w-full items-center gap-2 rounded-sm px-3 py-2 text-body ${active === index ? 'bg-white/85' : 'hover:bg-white/60'}`}
        >
          <UserRound size={16} strokeWidth={1.75} />
          <span>{person.name}</span>
          <span className="ml-auto text-caption text-fg-3">@{person.handle}</span>
        </button>
      ))}
      {query && (
        <button
          id={`${id}-${people.length}`}
          role="option"
          aria-selected={active === people.length}
          type="button"
          disabled={busy}
          onMouseDown={(e) => e.preventDefault()}
          onClick={onAdd}
          className={`flex w-full items-center gap-2 rounded-sm px-3 py-2 text-body ${active === people.length ? 'bg-white/85' : 'hover:bg-white/60'}`}
        >
          <Plus size={16} strokeWidth={1.75} />
          Add '{query}' to team
        </button>
      )}
    </div>
  );
}
