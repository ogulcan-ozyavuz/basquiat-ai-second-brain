import { useEffect, useState } from 'react';
import { Check, Circle } from 'lucide-react';
import { getPlatform } from '../../../platform';
import { useRepoQuery } from '../../../data/query';
import { Banner } from '../../../design';
import { ShortcutKeys } from '../../../app/ShortcutKeys';
import { errorText } from '../../settings/controls';
import { DEFAULT_GLOBAL } from '../../../app/keymap';
export function ShortcutsStep() {
  const platform = getPlatform();
  const [tried, setTried] = useState({ note: false, task: false });
  const [error, setError] = useState('');
  const query = useRepoQuery(['onboarding', 'shortcuts'], ['settings'], async (r) => ({
    note: await r.settings.get('shortcuts.quickNote', DEFAULT_GLOBAL.quickNote),
    task: await r.settings.get('shortcuts.quickTask', DEFAULT_GLOBAL.quickTask),
  }));
  useEffect(() => {
    let active = true;
    let unlisten: (() => void) | undefined;
    platform.events
      .listen('capture://open', ({ mode }) => {
        if (active) setTried((state) => ({ ...state, [mode]: true }));
      })
      .then((stop) => {
        if (active) unlisten = stop;
        else stop();
      })
      .catch((error) => {
        if (active) setError(errorText(error));
      });
    return () => {
      active = false;
      unlisten?.();
    };
  }, [platform]);
  return (
    <div className="space-y-6">
      <p className="text-body text-fg-2">A thought doesn’t wait. Capture it from any app.</p>
      <p className="font-mono text-mono-label text-fg-3">Try it now</p>
      {error && <Banner tone="danger">{error}</Banner>}
      {(['note', 'task'] as const).map((mode) => (
        <div
          key={mode}
          className="flex items-center justify-between gap-4 rounded-lg border border-glass-edge bg-surface/50 p-4"
        >
          <span className="flex items-center gap-3 text-label">
            {tried[mode] ? (
              <Check size={20} strokeWidth={1.75} className="text-id-emerald" aria-label={`${mode} shortcut tested`} />
            ) : (
              <Circle size={20} strokeWidth={1.75} className="text-fg-3" />
            )}
            {mode === 'note' ? 'Quick note' : 'Quick task'}
          </span>
          <ShortcutKeys
            large
            value={query.data?.[mode] ?? DEFAULT_GLOBAL[mode === 'note' ? 'quickNote' : 'quickTask']}
          />
        </div>
      ))}
      <p className="text-small text-fg-3">You can change these and every other shortcut in Settings › Shortcuts.</p>
    </div>
  );
}
