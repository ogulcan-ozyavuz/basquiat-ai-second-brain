import type { TaskStatus } from '../data/types';
import { cn } from './cn';
export const statusClasses = {
  todo: 'bg-subtle text-fg-2',
  in_progress: 'bg-id-azure/12 text-status-progress-fg',
  blocked: 'bg-id-rose/12 text-status-blocked-fg',
  done: 'bg-id-emerald/12 text-status-done-fg',
};
export function StatusDot({ status = 'todo' }: { status?: TaskStatus }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'inline-block size-2 shrink-0 rounded-pill',
        {
          todo: 'bg-gray-400',
          in_progress: 'bg-id-azure',
          blocked: 'bg-id-rose',
          done: 'bg-id-emerald',
        }[status],
      )}
    />
  );
}
