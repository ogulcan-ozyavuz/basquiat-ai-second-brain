import type { HTMLAttributes } from 'react';
import { cn } from './cn';
export function Kbd({ inverse, className, ...props }: HTMLAttributes<HTMLElement> & { inverse?: boolean }) {
  return (
    <kbd
      {...props}
      className={cn(
        'inline-flex min-h-5.5 min-w-5.5 items-center justify-center rounded-xs px-1.5 font-mono text-caption tabular-nums',
        inverse ? 'bg-white/14 text-white/70' : 'border border-line bg-gray-100 text-fg-3',
        className,
      )}
    />
  );
}
