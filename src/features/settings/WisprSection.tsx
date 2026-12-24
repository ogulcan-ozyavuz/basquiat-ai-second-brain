import { useEffect, useMemo, useState } from 'react';
import { useRepoQuery, useRepos } from '../../data/query';
import { Banner, Button, Checkbox, Dialog, ObsidianButton, Switch, toast } from '../../design';
import { formatRelative } from '../../lib/dates';
import { getPlatform } from '../../platform';
import type { WisprEntry, WisprStatus } from '../../platform/types';
import {
  appKey,
  dictationText,
  importable,
  importDictations,
  readWisprSettings,
  WISPR_KEYS,
  type Importable,
} from '../wispr/sync';
import { errorText, Field, useSettingsAction } from './controls';

/** Settings › Wispr Flow (PRODUCT F16, DESIGN §8.7). */
export function WisprSection() {
  const repos = useRepos();
  const platform = getPlatform();
  const action = useSettingsAction();
  const settings = useRepoQuery(['settings', 'wispr'], ['settings'], readWisprSettings);
  const imported = useRepoQuery(['wispr', 'imported'], ['wispr_imports', 'notes'], (r) =>
    r.notes.count({ sourceDetail: 'wispr' }),
  );
  const [status, setStatus] = useState<WisprStatus | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [history, setHistory] = useState<WisprEntry[] | null>(null);
  const [earlier, setEarlier] = useState<Importable[]>([]);
  const [confirming, setConfirming] = useState(false);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [historyError, setHistoryError] = useState('');

  useEffect(() => {
    let cancelled = false;
    async function refresh() {
      const next = await platform.wispr.status().catch((error): WisprStatus => ({
        state: 'error',
        path: '',
        error: errorText(error),
        appVersion: null,
        lastDictationAt: null,
      }));
      if (!cancelled) {
        setStatus(next);
        setNow(Date.now());
      }
    }
    void refresh();
    const timer = window.setInterval(() => void refresh(), 5_000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [platform]);

  const ok = status?.state === 'ok';
  const lastDictationAt = status?.lastDictationAt ?? null;
  const importing = progress !== null;
  useEffect(() => {
    // While importing, every new note would re-read the whole history; refresh once when it finishes.
    if (!ok || !settings.data || importing) return;
    let cancelled = false;
    const current = settings.data;
    void (async () => {
      try {
        const entries = await platform.wispr.read({ sinceMs: 0 });
        const before = current.enabled ? await importable(repos, entries, current, 'earlier', Date.now()) : [];
        if (!cancelled) {
          setHistory(entries);
          setEarlier(before);
          setHistoryError('');
        }
      } catch (error) {
        if (!cancelled) setHistoryError(errorText(error));
      }
    })();
    return () => {
      cancelled = true;
    };
    // A new dictation (lastDictationAt) or an import changes the app counts and the earlier list.
  }, [ok, lastDictationAt, settings.data, imported.data, importing, platform, repos]);

  const apps = useMemo(() => {
    const byApp = new Map<string, { key: string; name: string; count: number }>();
    for (const entry of history ?? []) {
      if (dictationText(entry, now) === null) continue;
      const key = appKey(entry);
      const row = byApp.get(key) ?? { key, name: entry.appName ?? (key || 'No app recorded'), count: 0 };
      row.count += 1;
      byApp.set(key, row);
    }
    return [...byApp.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
  }, [history, now]);

  if (!settings.data) return <p className="text-small text-fg-3">{settings.error?.message ?? 'Loading…'}</p>;
  const { enabled, excludedApps } = settings.data;
  const excluded = new Set(excludedApps);

  return (
    <div className="space-y-6">
      {action.errorBanner}
      {historyError && <Banner tone="danger">{historyError}</Banner>}
      <Field label="Connection">
        {status === null ? (
          <p className="text-small text-fg-3">Looking for Wispr Flow…</p>
        ) : status.state === 'not_found' ? (
          <p className="text-body text-fg-2">
            Wispr Flow not found. Install it and dictate once; Basquiat reads its history on this Mac.
          </p>
        ) : status.state === 'error' ? (
          <Banner tone="danger">
            Can't read Wispr Flow history. It may have been updated.
            {status.error && <span className="block font-mono text-mono-label">{status.error}</span>}
          </Banner>
        ) : (
          <p className="text-body text-fg-2">
            Connected
            {lastDictationAt !== null && ` · last dictation ${formatRelative(lastDictationAt, now).toLowerCase()}`}
          </p>
        )}
        <Switch
          label="Save every dictation as a note"
          checked={enabled}
          disabled={action.busy || (!enabled && !ok)}
          onCheckedChange={(on) =>
            void action.run(async () => {
              // Only dictations from now on arrive automatically; older ones need the explicit import below.
              if (on) await repos.settings.set(WISPR_KEYS.since, Date.now());
              await repos.settings.set(WISPR_KEYS.enabled, on);
            })
          }
        />
      </Field>
      {apps.length > 0 && (
        <Field
          label="Apps"
          help="Dictations are sent to Claude to be titled and filed, like any note. Turn off apps you don't want saved. Dictations into Basquiat itself are already notes and are skipped."
        >
          <ul className="space-y-2">
            {apps.map((app) => (
              <li key={app.key} className="flex items-center justify-between gap-3">
                <Checkbox
                  label={app.name}
                  checked={!excluded.has(app.key)}
                  disabled={action.busy}
                  onChange={(event) =>
                    void action.run(() =>
                      repos.settings.set(
                        WISPR_KEYS.excludedApps,
                        event.target.checked
                          ? excludedApps.filter((key) => key !== app.key)
                          : [...excludedApps, app.key],
                      ),
                    )
                  }
                />
                <span className="font-mono text-mono-num text-fg-3">{app.count}</span>
              </li>
            ))}
          </ul>
        </Field>
      )}
      {enabled && earlier.length > 0 && (
        <Field label="Earlier dictations">
          <p className="text-body text-fg-2">
            {earlier.length} dictations are from before you turned this on.
            {progress && ` Importing ${progress.done} of ${progress.total}…`}
          </p>
          <Button disabled={action.busy || progress !== null} onClick={() => setConfirming(true)}>
            Import {earlier.length} earlier dictations
          </Button>
        </Field>
      )}
      {confirming && (
        <Dialog
          open
          title={`Import ${earlier.length} earlier dictations?`}
          description="Each becomes a note in Dictations at the time you dictated it. The AI titles and files them with your API key, like any new note."
          onOpenChange={(open) => {
            if (!open) setConfirming(false);
          }}
          footer={
            <>
              <Button onClick={() => setConfirming(false)}>Cancel</Button>
              <ObsidianButton
                onClick={() => {
                  const items = earlier;
                  setConfirming(false);
                  setProgress({ done: 0, total: items.length });
                  void action
                    .run(async () => {
                      const count = await importDictations(repos, items, (done, total) => setProgress({ done, total }));
                      toast({ message: `${count} dictations imported`, tone: 'success' });
                    })
                    .finally(() => setProgress(null));
                }}
              >
                Import
              </ObsidianButton>
            </>
          }
        >
          {null}
        </Dialog>
      )}
    </div>
  );
}
