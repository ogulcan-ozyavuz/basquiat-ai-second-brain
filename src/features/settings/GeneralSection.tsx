import { useEffect, useState } from 'react';
import { useRepoQuery, useRepos } from '../../data/query';
import { Switch } from '../../design';
import { getPlatform, type ShortcutConfig } from '../../platform';
import { Field, selectClass, useSettingsAction } from './controls';
import { ShortcutRecorder } from './ShortcutRecorder';
export function GeneralSection() {
  const repos = useRepos();
  const platform = getPlatform();
  const action = useSettingsAction();
  const [autostart, setAutostart] = useState(false);
  const query = useRepoQuery(['settings', 'general'], ['settings'], async (r) => ({
    quickNote: await r.settings.get('shortcuts.quickNote', 'Control+Alt+N'),
    quickTask: await r.settings.get('shortcuts.quickTask', 'Control+Alt+T'),
    tray: await r.settings.get('ui.showInMenuBar', true),
    view: await r.settings.get('ui.defaultView', '/notes'),
  }));
  useEffect(() => {
    void action.run(async () => setAutostart(await platform.autostart.isEnabled()));
  }, [platform]);
  async function shortcut(which: keyof ShortcutConfig, value: string) {
    await action.run(async () => {
      const config = { quickNote: query.data!.quickNote, quickTask: query.data!.quickTask, [which]: value };
      const result = await platform.shortcuts.update(config);
      if (!result.ok) throw new Error(result.error);
      await repos.settings.set('shortcuts.' + which, value);
      await query.refetch();
    });
  }
  if (!query.data) return <p className="text-small text-fg-3">{query.error?.message ?? 'Loading preferences…'}</p>;
  return (
    <div className="space-y-6">
      {action.errorBanner}
      <Field label="Global shortcuts" help="Capture a thought from anywhere, without leaving what you’re doing.">
        <div className="space-y-3">
          <ShortcutRecorder
            label="Quick note"
            value={query.data.quickNote}
            onRecord={(value) => shortcut('quickNote', value)}
            disabled={action.busy}
          />
          <ShortcutRecorder
            label="Quick task"
            value={query.data.quickTask}
            onRecord={(value) => shortcut('quickTask', value)}
            disabled={action.busy}
          />
        </div>
      </Field>
      <div className="h-px bg-line-subtle" />
      <Field label="Startup">
        <div className="space-y-4">
          <div>
            <Switch
              label="Launch at login"
              checked={autostart}
              disabled={action.busy}
              onCheckedChange={(enabled) =>
                void action.run(async () => {
                  await platform.autostart.setEnabled(enabled);
                  setAutostart(enabled);
                })
              }
            />
          </div>
          <div>
            <Switch
              label="Show in menu bar"
              checked={query.data.tray}
              disabled={action.busy}
              onCheckedChange={(enabled) =>
                void action.run(async () => {
                  await platform.tray.setVisible(enabled);
                  await repos.settings.set('ui.showInMenuBar', enabled);
                  await query.refetch();
                })
              }
            />
          </div>
        </div>
      </Field>
      <label className="block space-y-2">
        <span className="font-mono text-mono-label text-fg-3">Default view on open</span>
        <select
          className={selectClass}
          value={query.data.view}
          onChange={(e) =>
            void action.run(async () => {
              await repos.settings.set('ui.defaultView', e.target.value);
              await query.refetch();
            })
          }
        >
          <option value="/notes">All notes</option>
          <option value="/tasks">My tasks</option>
          <option value="/team">Team</option>
          <option value="/graph">Graph</option>
        </select>
      </label>
    </div>
  );
}
