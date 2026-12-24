import { useRepoQuery, useRepos } from '../../data/query';
import { Button, Kbd } from '../../design';
import { getPlatform, type ShortcutConfig } from '../../platform';
import {
  APP_ACTIONS,
  canonicalShortcut,
  DEFAULT_GLOBAL,
  DEFAULT_KEYMAP,
  KEYMAP_SETTING,
  resolveKeymap,
  validateAppShortcut,
  validateGlobalShortcut,
  type AppActionId,
} from '../../app/keymap';
import { Field, useSettingsAction } from './controls';
import { ShortcutRecorder } from './ShortcutRecorder';

type Overrides = Partial<Record<AppActionId, string>>;
const GLOBAL_LABELS: Record<keyof ShortcutConfig, string> = { quickNote: 'Quick note', quickTask: 'Quick task' };
const GROUPS = ['General', 'Navigate', 'Note'] as const;
// Fixed keys, listed so every shortcut is discoverable in one place (PRODUCT §13).
const BUILT_IN: Array<[string, string[]]> = [
  ['Search, when not typing', ['/']],
  ['Save in Quick Capture', ['⌘', '↵']],
  ['Switch note / task in Quick Capture', ['⇥']],
  ['Private note in Quick Capture', ['⌘', '⇧', 'L']],
  ['Move · open · trash in lists', ['↑', '↓', '↵', '⌫']],
  ['Undo from a notification', ['⌘', 'Z']],
];

export function ShortcutsSection() {
  const repos = useRepos();
  const platform = getPlatform();
  const action = useSettingsAction();
  const query = useRepoQuery(['settings', 'shortcuts'], ['settings'], async (r) => ({
    quickNote: await r.settings.get<string>('shortcuts.quickNote', DEFAULT_GLOBAL.quickNote),
    quickTask: await r.settings.get<string>('shortcuts.quickTask', DEFAULT_GLOBAL.quickTask),
    overrides: await r.settings.get<Overrides>(KEYMAP_SETTING, {}),
  }));
  if (!query.data) return <p className="text-small text-fg-3">{query.error?.message ?? 'Loading shortcuts…'}</p>;
  const { quickNote, quickTask, overrides } = query.data;
  const globals: ShortcutConfig = { quickNote, quickTask };
  const keymap = resolveKeymap(overrides);
  const customized =
    APP_ACTIONS.some((a) => keymap[a.id] !== DEFAULT_KEYMAP[a.id]) ||
    quickNote !== DEFAULT_GLOBAL.quickNote ||
    quickTask !== DEFAULT_GLOBAL.quickTask;

  async function saveGlobals(next: ShortcutConfig) {
    const result = await platform.shortcuts.update(next);
    if (!result.ok) throw new Error(result.error);
    await repos.settings.set('shortcuts.quickNote', next.quickNote);
    await repos.settings.set('shortcuts.quickTask', next.quickTask);
    await query.refetch();
  }
  async function saveApp(id: AppActionId, value: string) {
    const shortcut = canonicalShortcut(value)!;
    const next: Overrides = { ...overrides };
    if (shortcut === DEFAULT_KEYMAP[id]) delete next[id];
    else next[id] = shortcut;
    await repos.settings.set(KEYMAP_SETTING, next);
    await query.refetch();
  }
  function checkApp(id: AppActionId) {
    return (value: string) => validateAppShortcut(value, id, keymap, [quickNote, quickTask]);
  }

  return (
    <div className="space-y-6">
      {action.errorBanner}
      <p className="text-small text-fg-3">Click a shortcut, then press the new keys. Esc cancels.</p>
      <Field label="Anywhere on your Mac" help="Capture a thought from any app, without switching to Basquiat.">
        <div className="space-y-1">
          {(Object.keys(GLOBAL_LABELS) as Array<keyof ShortcutConfig>).map((which) => {
            const other = which === 'quickNote' ? 'quickTask' : 'quickNote';
            const check = (value: string) =>
              validateGlobalShortcut(value, { label: GLOBAL_LABELS[other], value: globals[other] }, keymap);
            return (
              <ShortcutRecorder
                key={which}
                label={GLOBAL_LABELS[which]}
                value={globals[which]}
                validate={check}
                onRecord={(value) => saveGlobals({ ...globals, [which]: value })}
                onReset={
                  globals[which] === DEFAULT_GLOBAL[which]
                    ? undefined
                    : async () => {
                        const problem = check(DEFAULT_GLOBAL[which]);
                        if (problem) throw new Error(problem);
                        await saveGlobals({ ...globals, [which]: DEFAULT_GLOBAL[which] });
                      }
                }
                disabled={action.busy}
              />
            );
          })}
        </div>
      </Field>
      {GROUPS.map((group) => (
        <Field key={group} label={group === 'General' ? 'In Basquiat' : group}>
          <div className="space-y-1">
            {APP_ACTIONS.filter((a) => a.group === group).map((a) => (
              <ShortcutRecorder
                key={a.id}
                label={a.label}
                value={keymap[a.id]}
                validate={checkApp(a.id)}
                onRecord={(value) => saveApp(a.id, value)}
                onReset={
                  keymap[a.id] === DEFAULT_KEYMAP[a.id]
                    ? undefined
                    : async () => {
                        const problem = checkApp(a.id)(DEFAULT_KEYMAP[a.id]);
                        if (problem) throw new Error(problem);
                        await saveApp(a.id, DEFAULT_KEYMAP[a.id]);
                      }
                }
                disabled={action.busy}
              />
            ))}
          </div>
        </Field>
      ))}
      <Field label="Built in">
        <dl className="space-y-1">
          {BUILT_IN.map(([label, keys]) => (
            <div key={label} className="flex min-h-9 items-center justify-between gap-4">
              <dt className="text-label text-fg-2">{label}</dt>
              <dd className="flex gap-1">
                {keys.map((key) => (
                  <Kbd key={key}>{key}</Kbd>
                ))}
              </dd>
            </div>
          ))}
        </dl>
      </Field>
      {customized && (
        <div className="flex justify-end border-t border-line-subtle pt-4">
          <Button
            variant="ghost"
            size="sm"
            disabled={action.busy}
            onClick={() =>
              void action.run(async () => {
                await saveGlobals({ ...DEFAULT_GLOBAL });
                await repos.settings.set(KEYMAP_SETTING, {});
              })
            }
          >
            Reset all shortcuts
          </Button>
        </div>
      )}
    </div>
  );
}
