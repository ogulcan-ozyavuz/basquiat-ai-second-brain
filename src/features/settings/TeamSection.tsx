import { useState } from 'react';
import { Archive, Plus } from 'lucide-react';
import { useRepoQuery, useRepos } from '../../data/query';
import { Avatar, Banner, Button, Switch, TextInput } from '../../design';
import { ColorPicker, useSettingsAction } from './controls';
export function TeamSection() {
  const repos = useRepos();
  const action = useSettingsAction();
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState('');
  const [handle, setHandle] = useState('');
  const query = useRepoQuery(['settings', 'people'], ['people', 'notes', 'note_people', 'tasks'], (r) =>
    r.people.list(),
  );
  return (
    <div className="space-y-4">
      {action.errorBanner}
      {query.error && <Banner tone="danger">{query.error.message}</Banner>}
      <p className="text-small text-fg-3">People connect your notes and tasks. Team members can be assigned tasks.</p>
      {query.data?.map((person) => (
        <div key={person.id} className="space-y-3 rounded-lg border border-line p-3">
          <div className="flex items-center gap-2">
            <Avatar name={person.name} color={person.color} size={28} />
            <input
              aria-label={`Name for ${person.name}`}
              defaultValue={person.name}
              className="ds-input min-w-0 flex-1 rounded-sm px-1 py-1 text-label"
              onBlur={(event) => {
                const name = event.target.value.trim();
                if (name && name !== person.name)
                  void action.run(async () => {
                    await repos.people.update(person.id, { name });
                    await query.refetch();
                  });
                else event.target.value = person.name;
              }}
            />
            <ColorPicker
              label={`Color for ${person.name}`}
              value={person.color}
              onChange={(color) =>
                void action.run(async () => {
                  await repos.people.update(person.id, { color });
                  await query.refetch();
                })
              }
            />
            <Button
              variant="ghost"
              size="sm"
              aria-label={`Archive ${person.name}`}
              disabled={action.busy}
              onClick={() =>
                void action.run(async () => {
                  await repos.people.archive(person.id);
                  await query.refetch();
                })
              }
            >
              <Archive size={14} strokeWidth={1.75} />
            </Button>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <TextInput
              label="Handle"
              aria-label={`Handle for ${person.name}`}
              defaultValue={person.handle}
              onBlur={(event) => {
                const input = event.currentTarget;
                const handle = input.value.trim().replace(/^@/, '');
                if (handle && handle !== person.handle)
                  void action.run(async () => {
                    // The repository may suffix a colliding handle (e.g. deniz-2); show what was saved.
                    const saved = await repos.people.update(person.id, { handle });
                    input.value = saved.handle;
                    await query.refetch();
                  });
                else input.value = person.handle;
              }}
            />
            <TextInput
              label="Role"
              aria-label={`Role for ${person.name}`}
              defaultValue={person.role}
              onBlur={(event) => {
                const role = event.target.value;
                if (role !== person.role)
                  void action.run(async () => {
                    await repos.people.update(person.id, { role });
                    await query.refetch();
                  });
              }}
            />
          </div>
          <Switch
            label={`Team member: ${person.name}`}
            checked={person.isTeamMember}
            disabled={action.busy}
            onCheckedChange={(isTeamMember) =>
              void action.run(async () => {
                await repos.people.update(person.id, { isTeamMember });
                await query.refetch();
              })
            }
          />
          {person.openTaskCount > 0 && (
            <p className="text-caption text-fg-3">{person.openTaskCount} open tasks · Reassign before archiving.</p>
          )}
        </div>
      ))}
      {adding && (
        <form
          className="space-y-3 rounded-lg bg-subtle p-3"
          onSubmit={(event) => {
            event.preventDefault();
            void action.run(async () => {
              await repos.people.create({
                name: name.trim(),
                handle: handle.trim().replace(/^@/, '') || undefined,
                isTeamMember: true,
                createdBy: 'user',
              });
              setAdding(false);
              setName('');
              setHandle('');
              await query.refetch();
            });
          }}
        >
          <TextInput label="Name" value={name} onChange={(event) => setName(event.target.value)} required autoFocus />
          <TextInput
            label="Handle"
            placeholder="Optional — generated from name"
            value={handle}
            onChange={(event) => setHandle(event.target.value)}
          />
          <div className="flex gap-2">
            <Button type="submit" disabled={!name.trim()} loading={action.busy}>
              Save person
            </Button>
            <Button variant="ghost" onClick={() => setAdding(false)}>
              Cancel
            </Button>
          </div>
        </form>
      )}
      <Button icon={<Plus size={16} strokeWidth={1.75} />} onClick={() => setAdding(true)} disabled={adding}>
        Add person
      </Button>
    </div>
  );
}
