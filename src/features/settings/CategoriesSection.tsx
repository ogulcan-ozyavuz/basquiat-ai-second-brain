import { useState } from 'react';
import { Archive, GripVertical, ArrowUp, ArrowDown } from 'lucide-react';
import { useRepoQuery, useRepos } from '../../data/query';
import type { CategoryWithCount } from '../../data/types';
import { Banner, Button, Dialog, TextInput } from '../../design';
import { ColorPicker, useSettingsAction } from './controls';
export function CategoriesSection() {
  const repos = useRepos();
  const action = useSettingsAction();
  const [archive, setArchive] = useState<CategoryWithCount | null>(null);
  const [drag, setDrag] = useState<string | null>(null);
  const query = useRepoQuery(['settings', 'categories'], ['categories', 'notes'], (r) => r.categories.list());
  async function move(id: string, target: number) {
    const ordered = (query.data ?? []).filter((category) => category.id !== id);
    const index = Math.max(0, Math.min(target, ordered.length));
    await action.run(async () => {
      await repos.categories.reorder(id, ordered[index - 1]?.id ?? null, ordered[index]?.id ?? null);
      await query.refetch();
    });
  }
  return (
    <div className="space-y-4">
      <p className="text-small text-fg-3">Give the AI a clear home for each kind of note. Drag to reorder.</p>
      {action.errorBanner}
      {query.error && <Banner tone="danger">{query.error.message}</Banner>}
      {query.data?.map((category, index) => (
        <div
          key={category.id}
          onDragOver={(event) => {
            event.preventDefault();
          }}
          onDrop={(event) => {
            event.preventDefault();
            if (drag) void move(drag, index);
            setDrag(null);
          }}
          className="space-y-3 rounded-lg border border-line p-3"
        >
          <div className="flex items-center gap-2">
            <button
              type="button"
              draggable
              aria-label={`Drag ${category.name}`}
              onDragStart={(event) => {
                setDrag(category.id);
                event.dataTransfer.setData('text/plain', category.id);
              }}
              onDragEnd={() => setDrag(null)}
              className="ds-control cursor-grab rounded-sm text-fg-3"
            >
              <GripVertical size={16} strokeWidth={1.75} />
            </button>
            <ColorPicker
              label={`Color for ${category.name}`}
              value={category.color}
              onChange={(color) =>
                void action.run(async () => {
                  await repos.categories.update(category.id, { color });
                  await query.refetch();
                })
              }
            />
            <input
              aria-label={`Name for ${category.name}`}
              defaultValue={category.name}
              onBlur={(event) => {
                const name = event.target.value.trim();
                if (name && name !== category.name)
                  void action.run(async () => {
                    await repos.categories.update(category.id, { name });
                    await query.refetch();
                  });
                else event.target.value = category.name;
              }}
              className="ds-input min-w-0 flex-1 rounded-sm bg-transparent px-1 py-1 text-label"
            />
            <span className="font-mono text-caption text-fg-3">{category.noteCount}</span>
            <Button
              variant="ghost"
              size="sm"
              aria-label={`Archive ${category.name}`}
              onClick={() => setArchive(category)}
            >
              <Archive size={14} strokeWidth={1.75} />
            </Button>
          </div>
          <TextInput
            aria-label={`Description for ${category.name}`}
            placeholder="Tell the AI what belongs here"
            defaultValue={category.description}
            onBlur={(event) => {
              const description = event.target.value;
              if (description !== category.description)
                void action.run(async () => {
                  await repos.categories.update(category.id, { description });
                  await query.refetch();
                });
            }}
          />
          <div className="flex justify-end gap-1">
            <Button
              size="sm"
              variant="ghost"
              aria-label={`Move ${category.name} up`}
              disabled={index === 0 || action.busy}
              onClick={() => void move(category.id, index - 1)}
            >
              <ArrowUp size={12} strokeWidth={1.75} />
            </Button>
            <Button
              size="sm"
              variant="ghost"
              aria-label={`Move ${category.name} down`}
              disabled={index === (query.data?.length ?? 0) - 1 || action.busy}
              onClick={() => void move(category.id, index + 1)}
            >
              <ArrowDown size={12} strokeWidth={1.75} />
            </Button>
          </div>
        </div>
      ))}
      {archive && (
        <Dialog
          open
          title={`Archive ${archive.name}?`}
          description={`${archive.noteCount} notes will become Uncategorized and be queued for AI filing again.`}
          onOpenChange={(open) => {
            if (!open) setArchive(null);
          }}
          footer={
            <>
              <Button onClick={() => setArchive(null)}>Cancel</Button>
              <Button
                variant="danger"
                loading={action.busy}
                onClick={() =>
                  void action.run(async () => {
                    await repos.categories.archive(archive.id);
                    setArchive(null);
                    await query.refetch();
                  })
                }
              >
                Archive category
              </Button>
            </>
          }
        >
          {action.errorBanner}
        </Dialog>
      )}
    </div>
  );
}
