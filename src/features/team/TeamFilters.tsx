import { Avatar, Chip } from '../../design';
import type { Person } from '../../data/types';
export function TeamFilters({
  people,
  selected,
  onChange,
}: {
  people: Person[];
  selected: string[];
  onChange(ids: string[]): void;
}) {
  return (
    <div aria-label="Filter by person" className="flex flex-wrap items-center gap-2">
      {people.map((person) => (
        <Chip
          key={person.id}
          variant="filter"
          color={person.color}
          leading={<Avatar name={person.name} color={person.color} size={20} />}
          selected={selected.includes(person.id)}
          onClick={() =>
            onChange(
              selected.includes(person.id) ? selected.filter((id) => id !== person.id) : [...selected, person.id],
            )
          }
        >
          {person.name}
        </Chip>
      ))}
      {selected.length > 0 && (
        <button className="ds-control rounded px-2 text-small text-fg-3" onClick={() => onChange([])}>
          Clear
        </button>
      )}
    </div>
  );
}
