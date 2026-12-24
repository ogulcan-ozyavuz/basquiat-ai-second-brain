import type { ReactNode } from 'react';
import { CircleAlert, Info } from 'lucide-react';
import { cn } from './cn';
export function Banner({
  children,
  action,
  tone = 'warning',
}: {
  children: ReactNode;
  action?: ReactNode;
  tone?: 'warning' | 'danger' | 'neutral';
}) {
  return (
    <div
      role={tone === 'danger' ? 'alert' : 'status'}
      className={cn(
        'flex items-center gap-2 rounded-lg px-3.5 py-2.5 text-small',
        tone === 'warning'
          ? 'bg-id-amber/14 text-warning-fg'
          : tone === 'danger'
            ? 'bg-danger/10 text-danger-fg'
            : 'bg-subtle text-fg-2',
      )}
    >
      {tone === 'neutral' ? <Info size={16} strokeWidth={1.75} /> : <CircleAlert size={16} strokeWidth={1.75} />}
      <span className="flex-1">{children}</span>
      {action}
    </div>
  );
}
