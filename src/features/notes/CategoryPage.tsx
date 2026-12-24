import { useNavigate, useParams } from 'react-router';
import { Ellipsis } from 'lucide-react';
import { useRepoQuery, useRepos } from '../../data/query';
import { identityVar, Menu, toast } from '../../design';
import { EntityColor, EntityField } from './EntityFields';
import { NotesTimelinePage } from './NotesTimelinePage';
export function CategoryPage() {
  const { id = '' } = useParams();
  const repos = useRepos();
  const navigate = useNavigate();
  const category = useRepoQuery(['category', id], ['categories'], (r) => r.categories.get(id));
  if (category.isPending)
    return (
      <p role="status" className="p-8 text-body text-fg-3">
        Loading category…
      </p>
    );
  if (!category.data)
    return (
      <p className="p-8 text-body text-fg-3">{category.error ? "Couldn't load category." : 'Category not found.'}</p>
    );
  const c = category.data;
  return (
    <NotesTimelinePage
      key={id}
      scope={`category:${id}`}
      baseFilter={{ categoryId: id }}
      header={
        <div className="space-y-3">
          <div className="flex items-center gap-3">
            <span className="size-7 shrink-0 rounded-pill" style={{ background: identityVar(c.color) }} />
            <EntityField
              key={`name:${id}`}
              label="Category name"
              title
              value={c.name}
              onSave={(name) => repos.categories.update(id, { name })}
            />
            <Menu
              trigger={
                <button
                  className="ds-control flex size-8 shrink-0 items-center justify-center rounded-pill hover:bg-hover"
                  aria-label="Category menu"
                >
                  <Ellipsis size={16} strokeWidth={1.75} />
                </button>
              }
              items={[
                {
                  value: 'rename',
                  label: 'Rename',
                  onSelect: () => document.querySelector<HTMLInputElement>('[aria-label="Category name"]')?.focus(),
                },
                {
                  value: 'archive',
                  label: 'Archive',
                  onSelect: () => {
                    void repos.categories
                      .archive(id)
                      .then(() => navigate('/notes'))
                      .catch((error) => toast({ message: String(error), tone: 'warning' }));
                  },
                },
              ]}
            />
          </div>
          <EntityField
            key={`description:${id}`}
            label="Description to guide AI filing"
            multiline
            value={c.description}
            onSave={(description) => repos.categories.update(id, { description })}
          />
          <EntityColor
            value={c.color}
            onChange={(color) => {
              void repos.categories
                .update(id, { color })
                .catch((error) => toast({ message: String(error), tone: 'warning' }));
            }}
          />
        </div>
      }
    />
  );
}
