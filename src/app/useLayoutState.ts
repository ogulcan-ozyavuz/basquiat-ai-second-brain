import { useCallback, useEffect, useRef, useState } from 'react';
import type { SettingsRepo } from '../data/repos/types';
import { useRepos } from '../data/query';
import { toast } from '../design';
export interface LayoutState {
  sidebar: boolean;
  open: boolean;
  width: number;
  tab: string;
  sections: Record<string, boolean>;
}
const defaults: LayoutState = { sidebar: false, open: true, width: 440, tab: 'graph', sections: {} };
const KEYS: Record<keyof LayoutState, string> = {
  sidebar: 'ui.sidebar',
  open: 'ui.rightPanel.open',
  width: 'ui.rightPanel.width',
  tab: 'ui.rightPanel.tab',
  sections: 'ui.sections',
};
const WIDTH_SAVE_DELAY_MS = 300;
export async function loadLayout(settings: SettingsRepo): Promise<LayoutState> {
  const [sidebar, open, width, tab, sections] = await Promise.all([
    settings.get('ui.sidebar', false),
    settings.get('ui.rightPanel.open', true),
    settings.get('ui.rightPanel.width', 440),
    settings.get('ui.rightPanel.tab', 'graph'),
    settings.get('ui.sections', {} as Record<string, boolean>),
  ]);
  return { sidebar, open, width: Math.max(360, Math.min(640, width)), tab, sections };
}
export async function saveLayout(settings: SettingsRepo, state: LayoutState) {
  await Promise.all([
    settings.set('ui.sidebar', state.sidebar),
    settings.set('ui.rightPanel.open', state.open),
    settings.set('ui.rightPanel.width', state.width),
    settings.set('ui.rightPanel.tab', state.tab),
    settings.set('ui.sections', state.sections),
  ]);
}
export function useLayoutState() {
  const { settings } = useRepos();
  const [state, setState] = useState(defaults);
  const current = useRef(defaults);
  const writes = useRef(Promise.resolve());
  const widthTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let active = true;
    void loadLayout(settings)
      .catch(() => {
        toast({ message: 'Could not restore layout; using defaults', tone: 'warning' });
        return defaults;
      })
      .then((value) => {
        if (!active) return;
        current.current = value;
        setState(value);
        setReady(true);
      });
    return () => {
      active = false;
    };
  }, [settings]);
  // Each changed key is written on its own; a dragged width is coalesced so a resize doesn't flood the DB.
  const persist = useCallback(
    (key: keyof LayoutState) => {
      writes.current = writes.current
        .then(() => settings.set(KEYS[key], current.current[key]))
        .catch(() => {
          toast({ message: 'Could not save layout', tone: 'warning' });
        });
    },
    [settings],
  );
  useEffect(
    () => () => {
      if (widthTimer.current === undefined) return;
      clearTimeout(widthTimer.current);
      persist('width');
    },
    [persist],
  );
  const update = useCallback(
    (patch: Partial<LayoutState>) => {
      const next = { ...current.current, ...patch };
      current.current = next;
      setState(next);
      for (const key of Object.keys(patch) as Array<keyof LayoutState>) {
        if (key !== 'width') {
          persist(key);
          continue;
        }
        clearTimeout(widthTimer.current);
        widthTimer.current = setTimeout(() => {
          widthTimer.current = undefined;
          persist('width');
        }, WIDTH_SAVE_DELAY_MS);
      }
    },
    [persist],
  );
  return { state, update, ready };
}
