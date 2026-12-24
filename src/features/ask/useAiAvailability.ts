import { useSyncExternalStore } from 'react';
import { useAiRuntime } from './AiRuntimeContext';
export function useAiAvailability() {
  const runtime = useAiRuntime();
  return useSyncExternalStore(runtime.subscribe, runtime.availability, runtime.availability);
}
