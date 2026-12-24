import type { HTMLAttributes } from 'react';
import { cn } from './cn';
export function Badge({
  variant = 'count',
  className,
  ...props
}: HTMLAttributes<HTMLSpanElement> & { variant?: 'count' | 'subtle' | 'dot' }) {
  return (
    <span
      {...props}
      className={cn(
        'inline-flex shrink-0 items-center justify-center rounded-pill text-caption tabular-nums',
        variant === 'dot' ? 'size-2 bg-ink' : 'min-h-4.5 min-w-4.5 px-1.5',
        variant === 'subtle' ? 'bg-subtle font-mono text-fg-3' : 'bg-ink text-fg-inverse',
        className,
      )}
    />
  );
}
