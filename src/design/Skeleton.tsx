import type { HTMLAttributes } from 'react';
import { cn } from './cn';
export function Skeleton({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div aria-hidden="true" {...props} className={cn('ds-shimmer h-2.5 rounded-pill', className)} />;
}
