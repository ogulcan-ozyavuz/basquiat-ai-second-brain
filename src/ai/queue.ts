import Anthropic from '@anthropic-ai/sdk';
import { AiAuthError } from './types';
import { errorText, type AiDeps } from './deps';
import { runClassify } from './classify';
import { runLink } from './link';
import { runProjectBrief } from './brief';
type State = { paused: boolean; reason: 'offline' | 'auth' | null };
export function createJobQueue(
  deps: AiDeps & {
    isOnline(): boolean;
    onAuthError(): void;
    onStateChange?(s: State): void;
    timers?: { set(fn: () => void, ms: number): unknown; clear(h: unknown): void };
  },
) {
  const timers = deps.timers ?? {
    set: (fn: () => void, ms: number) => setTimeout(fn, ms),
    clear: (h: unknown) => clearTimeout(h as ReturnType<typeof setTimeout>),
  };
  let running = false,
    pumping = false,
    active = 0,
    timer: unknown,
    reason: State['reason'] = null,
    generation = 0;
  const state = (next: State['reason']) => {
    if (next !== reason) {
      reason = next;
      deps.onStateChange?.({ paused: !!reason, reason });
    }
  };
  const schedule = (ms = 30000) => {
    timers.clear(timer);
    if (running) timer = timers.set(wake, ms);
  };
  async function execute(job: Awaited<ReturnType<AiDeps['repos']['jobs']['claimNext']>>) {
    if (!job) return;
    try {
      await { classify: runClassify, link: runLink, project_brief: runProjectBrief }[job.kind](job.targetId, deps);
      await deps.repos.jobs.complete(job.id);
    } catch (e) {
      const error = e as { status?: number; headers?: Headers };
      let retry: number | null = null;
      if (e instanceof AiAuthError || error.status === 401 || error.status === 403) {
        state('auth');
        deps.onAuthError();
        retry = deps.now();
      } else if (
        e instanceof TypeError ||
        (e instanceof Anthropic.APIConnectionError && e.cause instanceof TypeError)
      ) {
        state('offline');
        retry = deps.now();
      } else if (job.attempts < 5) {
        if (error.status === 429) {
          const value = error.headers?.get('retry-after');
          const seconds = Number(value);
          retry =
            deps.now() +
            (value && Number.isFinite(seconds)
              ? Math.max(0, seconds) * 1000
              : Math.max(0, Date.parse(value ?? '') - deps.now()) || 5000);
        } else if (e instanceof Anthropic.APIConnectionError || (error.status !== undefined && error.status >= 500))
          retry = deps.now() + 5000 * 2 ** job.attempts;
      }
      await deps.repos.jobs.fail(job.id, errorText(e), retry);
      if (retry !== null && !reason) schedule(Math.max(0, retry - deps.now()));
    } finally {
      active--;
      void pump();
    }
  }
  async function pump() {
    if (!running || pumping || reason === 'auth') return;
    if (!deps.isOnline()) {
      state('offline');
      return;
    }
    if (reason === 'offline') return;
    pumping = true;
    const epoch = generation;
    try {
      while (running && generation === epoch && active < 2 && !reason) {
        const job = await deps.repos.jobs.claimNext(deps.now());
        if (!job) break;
        if (!running || generation !== epoch) {
          await deps.repos.jobs.fail(job.id, 'Worker stopped', deps.now());
          break;
        }
        active++;
        void execute(job);
      }
    } finally {
      pumping = false;
    }
  }
  function wake() {
    if (!running) return;
    if (reason === 'offline' && deps.isOnline()) state(null);
    schedule();
    void pump();
  }
  return {
    start() {
      if (running) return;
      running = true;
      generation++;
      state(null);
      const epoch = generation;
      void deps.repos.jobs.recoverStuck(deps.now() - 120000).then(() => {
        if (running && generation === epoch) wake();
      });
    },
    stop() {
      running = false;
      generation++;
      timers.clear(timer);
    },
    wake,
  };
}
