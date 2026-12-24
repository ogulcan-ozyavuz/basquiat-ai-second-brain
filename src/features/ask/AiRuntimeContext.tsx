// Lead-owned contract: the app shell provides the AI runtime; AI features read it with useAiRuntime().
import { createContext, useContext, type ReactNode } from 'react';
import type { AiRuntime } from '../../ai/runtime';

const AiRuntimeContext = createContext<AiRuntime | null>(null);

export function AiRuntimeProvider({ runtime, children }: { runtime: AiRuntime; children: ReactNode }) {
  return <AiRuntimeContext.Provider value={runtime}>{children}</AiRuntimeContext.Provider>;
}

export function useAiRuntime(): AiRuntime {
  const runtime = useContext(AiRuntimeContext);
  if (!runtime) throw new Error('useAiRuntime() called outside <AiRuntimeProvider>');
  return runtime;
}
