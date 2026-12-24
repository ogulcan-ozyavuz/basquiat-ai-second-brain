import { useMemo } from 'react';
import { useRepoQuery } from '../data/query';
import { KEYMAP_SETTING, resolveKeymap, type Keymap } from './keymap';

/** The current in-app keymap; updates everywhere as soon as Settings › Shortcuts saves a change. */
export function useKeymap(): Keymap {
  const { data } = useRepoQuery(['settings', KEYMAP_SETTING], ['settings'], (r) =>
    r.settings.get<Record<string, string>>(KEYMAP_SETTING, {}),
  );
  return useMemo(() => resolveKeymap(data), [data]);
}
