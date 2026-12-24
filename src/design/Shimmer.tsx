import type { HTMLAttributes } from 'react';
import { cn } from './cn';
export function Shimmer({ className, ...props }: HTMLAttributes<HTMLSpanElement>) {
  return <span {...props} className={cn('ds-shimmer-text text-fg-3', className)} />;
}
