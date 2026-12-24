import { SegmentedTabs, type SegmentedTabsProps } from './SegmentedTabs';
import { cn } from './cn';
export function TabCard({ className, ...props }: Omit<SegmentedTabsProps, 'appearance'>) {
  return (
    <SegmentedTabs {...props} className={cn('rounded-xl border border-line bg-surface p-2 shadow-e1', className)} />
  );
}
