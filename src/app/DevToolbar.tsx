import type { Platform } from '../platform/types';
import { toast } from '../design';
export function DevToolbar({ platform }: { platform: Platform }) {
  if (platform.kind !== 'web') return null;
  return (
    <div
      aria-label="Development controls"
      className="fixed bottom-1 left-2 z-40 flex gap-2 rounded-pill border border-line bg-surface px-2 py-1 text-caption text-fg-3 shadow-e1"
    >
      {(['note', 'task'] as const).map((mode) => (
        <button
          key={mode}
          className="rounded-pill px-1 hover:bg-hover"
          onClick={() =>
            void platform.capture.show(mode).catch(() => toast({ message: 'Could not open capture', tone: 'warning' }))
          }
        >
          Quick {mode}
        </button>
      ))}
    </div>
  );
}
