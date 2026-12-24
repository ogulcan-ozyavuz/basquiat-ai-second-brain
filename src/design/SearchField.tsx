import type { ButtonHTMLAttributes } from 'react';
import { cn } from './cn';
import { Kbd } from './Kbd';
export function SearchField({ className, children = 'Search', ...props }: ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      {...props}
      className={cn(
        'ds-control flex h-10 w-full items-center justify-between rounded-pill border border-line bg-surface pr-2 pl-4 text-label shadow-inset-track hover:bg-hover',
        className,
      )}
    >
      <span>{children}</span>
      <Kbd className="rounded-pill">/</Kbd>
    </button>
  );
}
