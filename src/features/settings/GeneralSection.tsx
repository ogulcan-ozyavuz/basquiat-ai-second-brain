import { useEffect, useState } from 'react';
import { useRepoQuery, useRepos } from '../../data/query';
import { Switch } from '../../design';
import { getPlatform } from '../../platform';
import { Field, selectClass, useSettingsAction } from './controls';
export function GeneralSection() {
  const repos = useRepos();
  const platform = getPlatform();
  const action = useSettingsAction();
  const [autostart, setAutostart] = useState(false);
  const query = useRepoQuery(['settings', 'general'], ['settings'], async (r) => ({
    tray: await r.settings.get('ui.showInMenuBar', true),
    view: await r.settings.get('ui.defaultView', '/notes'),
  }));
  useEffect(() => {
    void action.run(async () => setAutostart(await platform.autostart.isEnabled()));
  }, [platform]);
  if (!query.data) return <p className="text-small text-fg-3">{query.error?.message ?? 'Loading preferences…'}</p>;
  return (
    <div className="space-y-6">
      {action.errorBanner}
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
