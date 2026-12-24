// Main-window AI lifecycle. Capture windows persist jobs; this runtime owns their worker.
import type { Repos } from '../data/repos/types';
import type { Platform } from '../platform/types';
import type { AiDeps } from './deps';
import { createAnthropicClient } from './client';
import { resolveModels } from './models';
import { createJobQueue } from './queue';
import { shouldReclassify } from './reclassify';
import { AiAuthError, type AiClient } from './types';
import { todayIso } from '../lib/dates';
import type { DbChange } from '../data/types';

export type AiAvailability = 'ready' | 'no_key' | 'offline' | 'auth_error';

export interface AiRuntime {
  availability(): AiAvailability;
  /** Called on every availability change; returns an unsubscribe function. */
  subscribe(listener: (availability: AiAvailability) => void): () => void;
  /** Re-reads the API key and model preferences (after Settings changes) and restarts the queue. */
  reload(): Promise<void>;
  /** Null until the runtime is ready (key present, models resolved). */
  deps(): AiDeps | null;
  stop(): void;
}

/** Starts the AI job queue and classify triggers for the main window (PRODUCT §10.2, F5 §1). */
export function startAiRuntime({ platform, repos }: { platform: Platform; repos: Repos }): AiRuntime {
  let stopped = false,
    generation = 0,
    hasKey = false,
    authError = false;
  let current: AiDeps | null = null,
    state: AiAvailability = 'no_key';
  let queue: { start(): void; stop(): void; wake(): void } | null = null;
  const listeners = new Set<(availability: AiAvailability) => void>();
  const unlisten: Array<() => void> = [];
  // Last classified body per note, filled only for notes seen this session (no startup preload of every body).
  // A note first edited after a restart has no entry, so shouldReclassify treats it as changed — one extra classify.
  const lastClassified = new Map<string, string>();
  const lastObserved = new Map<string, string>();
  const idle = new Map<string, ReturnType<typeof setTimeout>>();
  const demo =
    import.meta.env.DEV &&
    platform.kind === 'web' &&
    typeof location !== 'undefined' &&
    new URLSearchParams(location.search).get('aiDemo') === '1';
  const online = () => typeof navigator === 'undefined' || navigator.onLine;
  function updateAvailability() {
    const next = !hasKey ? 'no_key' : !online() ? 'offline' : authError ? 'auth_error' : 'ready';
    if (!stopped && state !== next) {
      state = next;
      listeners.forEach((listener) => listener(state));
    }
  }
  function authenticationFailed(epoch: number) {
    if (stopped || epoch !== generation) return;
    authError = true;
    queue?.stop();
    updateAvailability();
  }
  async function enqueueAfterIdle(id: string) {
    idle.delete(id);
    if (stopped || !(await repos.settings.get('ai.autoOrganize', true))) return;
    const note = await repos.notes.get(id);
    if (stopped || !note || note.aiExcluded || note.deletedAt !== null || note.contentHash === note.aiHash) return;
    if (!note.title.trim() && !note.bodyMd.trim()) return; // an empty new note has nothing to organize yet
    if (shouldReclassify(lastClassified.get(id) ?? null, note.bodyMd)) {
      await repos.jobs.enqueue('classify', id);
      queue?.wake();
    }
  }
  async function observe(change: DbChange) {
    if (stopped) return;
    if (change.tables.includes('ai_jobs') || change.tables.includes('notes')) queue?.wake();
    if (!change.tables.includes('notes')) return;
    const ids = change.ids ?? [];
    for (const id of ids) {
      const note = await repos.notes.get(id);
      if (stopped) return;
      if (!note || note.aiExcluded || note.deletedAt !== null) {
        clearTimeout(idle.get(id));
        idle.delete(id);
        lastClassified.delete(id);
        lastObserved.delete(id);
        continue;
      }
      if (note.aiHash === note.contentHash) {
        lastClassified.set(id, note.bodyMd);
        clearTimeout(idle.get(id));
        idle.delete(id);
      }
      if (lastObserved.get(id) === note.contentHash) continue;
      lastObserved.set(id, note.contentHash);
      clearTimeout(idle.get(id));
      idle.delete(id);
      if (note.aiHash !== note.contentHash)
        idle.set(
          id,
          setTimeout(() => {
            void enqueueAfterIdle(id).catch(console.error);
          }, 30000),
        );
    }
  }
  async function reload() {
    if (stopped) return;
    const epoch = ++generation;
    queue?.stop();
    queue = null;
    current = null;
    const [apiKey, fast, smart] = await Promise.all([
      platform.keychain.getApiKey(),
      repos.settings.get<string | undefined>('ai.fastModel', undefined),
      repos.settings.get<string | undefined>('ai.smartModel', undefined),
    ]);
    if (stopped || epoch !== generation) return;
    hasKey = !!apiKey || demo;
    authError = false;
    if (!apiKey && !demo) {
      updateAvailability();
      return;
    }
    const raw = demo
      ? (await import('../features/ask/demoClient')).createDemoClient(repos)
      : createAnthropicClient({
          apiKey: apiKey!,
          onUsage: (row) => {
            void repos.aiLog.recordUsage(row).catch(console.error);
          },
        });
    async function observeAuth<T>(request: Promise<T>): Promise<T> {
      try {
        return await request;
      } catch (error) {
        if (error instanceof AiAuthError) authenticationFailed(epoch);
        throw error;
      }
    }
    const client: AiClient = {
      create: (params, options) => observeAuth(raw.create(params, options)),
      stream: (params, options) => observeAuth(raw.stream(params, options)),
      listModels: () => observeAuth(raw.listModels()),
    };
    const models = await resolveModels(client, { fast, smart });
    if (stopped || epoch !== generation) return;
    current = {
      client,
      repos,
      models,
      now: Date.now,
      today: todayIso,
      timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    };
    queue = createJobQueue({ ...current, isOnline: online, onAuthError: () => authenticationFailed(epoch) });
    if (!authError && !demo) queue.start();
    updateAvailability();
  }
  const connectivity = () => {
    updateAvailability();
    if (online() && !authError) queue?.wake();
  };
  if (typeof window !== 'undefined') {
    window.addEventListener('online', connectivity);
    window.addEventListener('offline', connectivity);
  }
  void platform.events
    .listen('db://changed', (change) => {
      void observe(change).catch(console.error);
    })
    .then((stop) => (stopped ? stop() : unlisten.push(stop)))
    .catch(console.error);
  void reload().catch((error) => {
    console.error('AI runtime could not start', error);
  });
  return {
    availability: () => state,
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    reload,
    deps: () => current,
    stop() {
      stopped = true;
      generation++;
      queue?.stop();
      current = null;
      idle.forEach(clearTimeout);
      idle.clear();
      unlisten.forEach((stop) => stop());
      listeners.clear();
      if (typeof window !== 'undefined') {
        window.removeEventListener('online', connectivity);
        window.removeEventListener('offline', connectivity);
      }
    },
  };
}
