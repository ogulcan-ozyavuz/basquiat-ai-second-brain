import { useMemo } from 'react';
import { useRepos } from '../data/query';
import { NoteEditor } from '../features/editor';

export function NoteMode({
  text,
  onChange,
  onSave,
  disabled,
}: {
  text: string;
  onChange(text: string): void;
  onSave(): void;
  disabled: boolean;
}) {
  const repos = useRepos();
  const suggestions = useMemo(
    () => ({
      people: (query: string) => repos.people.search(query),
      notes: (query: string) => repos.notes.findByTitlePrefix(query),
    }),
    [repos],
  );
  const tags = [...new Set(text.match(/(?<!\S)#[\p{L}\p{N}_-]+/gu) ?? [])];
  return (
    <>
      <NoteEditor
        valueMd={text}
        onChange={onChange}
        suggestions={suggestions}
        variant="capture"
        editable={!disabled}
        onSubmit={onSave}
        placeholder="Write or dictate a thought…"
      />
      {tags.length > 0 && (
        <div className="mb-3 flex flex-wrap gap-2">
          {tags.map((tag) => (
            <span key={tag} className="rounded-pill bg-glass-track px-2 py-1 text-caption text-fg-2">
              {tag}
            </span>
          ))}
        </div>
      )}
    </>
  );
}
