import { useEffect, useRef, useState } from 'react';
import { createAnthropicClient, type AiModelInfo } from '../../ai';
import { useRepoQuery, useRepos } from '../../data/query';
import { Banner, Button, Switch, TextInput } from '../../design';
import { getPlatform } from '../../platform';
import { useAiRuntime } from '../ask/AiRuntimeContext';
import { errorText, Field, selectClass, useSettingsAction } from './controls';

export function ApiKeyField({ onSaved, showModels = true }: { onSaved?: () => void; showModels?: boolean }) {
  const platform = getPlatform();
  const runtime = useAiRuntime();
  const action = useSettingsAction();
  const [key, setKey] = useState('');
  const dirty = useRef(false);
  const [status, setStatus] = useState('');
  const [models, setModels] = useState<AiModelInfo[]>([]);
  useEffect(() => {
    let active = true;
    platform.keychain
      .getApiKey()
      .then(async (value) => {
        if (!active || dirty.current) return;
        setKey(value ?? '');
        if (value && showModels) {
          const available = await createAnthropicClient({ apiKey: value, onUsage: () => {} }).listModels();
          if (active && !dirty.current) setModels(available);
        }
      })
      .catch((error) => {
        if (active) setStatus(errorText(error));
      });
    return () => {
      active = false;
    };
  }, [platform, showModels]);
  async function save() {
    if (key.trim()) await platform.keychain.setApiKey(key.trim());
    else await platform.keychain.deleteApiKey();
    await runtime.reload();
    onSaved?.();
  }
  return (
    <div className="space-y-4">
      <div className="flex items-end gap-2">
        <div className="min-w-0 flex-1">
          <TextInput
            label="Anthropic API key"
            type="password"
            autoComplete="off"
            spellCheck={false}
            disabled={action.busy}
            value={key}
            placeholder="sk-ant-…"
            onChange={(e) => {
              dirty.current = true;
              setKey(e.target.value);
              setStatus('');
              setModels([]);
            }}
          />
        </div>
        <Button
          size="sm"
          disabled={action.busy}
          onClick={() =>
            void action.run(async () => {
              dirty.current = true;
              setKey(await navigator.clipboard.readText());
              setStatus('');
              setModels([]);
            })
          }
        >
          Paste
        </Button>
        <Button
          disabled={!key.trim()}
          loading={action.busy}
          onClick={() =>
            void action.run(async () => {
              setStatus('');
              try {
                setModels(await createAnthropicClient({ apiKey: key.trim(), onUsage: () => {} }).listModels());
                setStatus('OK');
              } catch (error) {
                setStatus(errorText(error));
              }
            })
          }
        >
          Test
        </Button>
      </div>
      <p className="text-small text-fg-3">
        {platform.kind === 'tauri'
          ? 'Your key is stored in the macOS Keychain.'
          : 'Dev mode: your key is kept in this browser’s storage. The app stores it in the macOS Keychain.'}{' '}
        Notes you allow AI to organize are sent to Anthropic. Private notes are never sent.
      </p>
      {status && (
        <span
          role="status"
          className={`inline-flex rounded-pill px-2.5 py-1 text-small ${status === 'OK' ? 'bg-id-emerald/12 text-status-done-fg' : 'bg-danger/10 text-danger-fg'}`}
        >
          {status}
        </span>
      )}
      {action.errorBanner}
      <div className="flex gap-2">
        <Button size="sm" disabled={action.busy} onClick={() => void action.run(save)}>
          Save key
        </Button>
        <Button
          size="sm"
          variant="ghost"
          disabled={action.busy || !key}
          onClick={() =>
            void action.run(async () => {
              await platform.keychain.deleteApiKey();
              setKey('');
              setModels([]);
              setStatus('');
              await runtime.reload();
            })
          }
        >
          Remove key
        </Button>
      </div>
      {showModels && <ModelPreferences models={models} />}
    </div>
  );
}
function ModelPreferences({ models }: { models: AiModelInfo[] }) {
  const repos = useRepos();
  const runtime = useAiRuntime();
  const action = useSettingsAction();
  const query = useRepoQuery(['settings', 'models'], ['settings'], async (r) => ({
    fast: await r.settings.get('ai.fastModel', ''),
    smart: await r.settings.get('ai.smartModel', ''),
  }));
  return (
    <div className="space-y-4">
      {action.errorBanner}
      {models.length === 0 && <p className="text-small text-fg-3">Test your key to load available models.</p>}
      {(['fast', 'smart'] as const).map((kind) => (
        <label key={kind} className="block space-y-2">
          <span className="font-mono text-mono-label text-fg-3">{kind === 'fast' ? 'Fast model' : 'Smart model'}</span>
          <select
            className={selectClass}
            value={query.data?.[kind] ?? ''}
            disabled={action.busy || models.length === 0}
            onChange={(e) => {
              const value = e.target.value;
              void action.run(async () => {
                await repos.settings.set(`ai.${kind}Model`, value);
                await runtime.reload();
                await query.refetch();
              });
            }}
          >
            <option value="">Automatic ({kind === 'fast' ? 'Haiku' : 'Sonnet'})</option>
            {query.data?.[kind] && !models.some((model) => model.id === query.data?.[kind]) && (
              <option value={query.data[kind]}>{query.data[kind]} (unavailable)</option>
            )}
            {models.map((model) => (
              <option key={model.id} value={model.id}>
                {model.displayName}
              </option>
            ))}
          </select>
        </label>
      ))}
    </div>
  );
}
export function AiSection() {
  const repos = useRepos();
  const runtime = useAiRuntime();
  const action = useSettingsAction();
  const month = new Date();
  month.setDate(1);
  month.setHours(0, 0, 0, 0);
  const query = useRepoQuery(['settings', 'ai', month.getTime()], ['settings', 'ai_usage', 'notes'], async (r) => ({
    auto: await r.settings.get('ai.autoOrganize', true),
    usage: await r.aiLog.usageSince(month.getTime()),
    accuracy: await r.notes.filingAccuracy(),
  }));
  const data = query.data;
  return (
    <div className="space-y-6">
      <ApiKeyField />
      {action.errorBanner}
      {query.error && <Banner tone="danger">{query.error.message}</Banner>}
      <Switch
        label="Auto-organize new notes"
        checked={data?.auto ?? true}
        disabled={!data || action.busy}
        onCheckedChange={(value) =>
          void action.run(async () => {
            await repos.settings.set('ai.autoOrganize', value);
            await runtime.reload();
            await query.refetch();
          })
        }
      />
      <Field
        label="Usage this month"
        help="Estimated USD at standard model rates; cache reads are included. Actual billing may differ."
      >
        {data && (
          <>
            <div className="grid grid-cols-3 gap-3 rounded-lg bg-subtle p-3">
              {[
                [
                  'Tokens in',
                  data.usage.reduce((n, row) => n + row.inputTokens + row.cacheReadTokens, 0).toLocaleString('en-US'),
                ],
                ['Tokens out', data.usage.reduce((n, row) => n + row.outputTokens, 0).toLocaleString('en-US')],
                ['Est. cost', estimateCost(data.usage)],
              ].map(([label, value]) => (
                <div key={label}>
                  <p className="text-caption text-fg-3">{label}</p>
                  <p className="mt-1 font-mono text-label">{value}</p>
                </div>
              ))}
            </div>
            {[...new Set(data.usage.map((row) => row.feature))].map((feature) => (
              <p key={feature} className="flex justify-between text-small text-fg-2">
                <span>{feature}</span>
                <span className="font-mono">
                  {data.usage
                    .filter((row) => row.feature === feature)
                    .reduce((n, row) => n + row.inputTokens + row.cacheReadTokens, 0)
                    .toLocaleString('en-US')}{' '}
                  in ·{' '}
                  {data.usage
                    .filter((row) => row.feature === feature)
                    .reduce((n, row) => n + row.outputTokens, 0)
                    .toLocaleString('en-US')}{' '}
                  out
                </span>
              </p>
            ))}
          </>
        )}
      </Field>
      <Field label="Filing accuracy" help="AI-filed notes that still use the suggested category.">
        <p className="font-mono text-heading">
          {data?.accuracy.total
            ? `${Math.round((data.accuracy.kept / data.accuracy.total) * 100)}%`
            : 'No AI-filed notes yet'}
        </p>
      </Field>
    </div>
  );
}
function estimateCost(rows: { model: string; inputTokens: number; outputTokens: number; cacheReadTokens: number }[]) {
  let cost = 0;
  for (const row of rows) {
    const rate = row.model.includes('haiku-4-5') ? [1, 5] : row.model.includes('sonnet-4') ? [3, 15] : null;
    if (!rate) return 'Unavailable';
    cost += ((row.inputTokens + row.cacheReadTokens * 0.1) * rate[0]! + row.outputTokens * rate[1]!) / 1_000_000;
  }
  return '$' + cost.toFixed(4);
}
