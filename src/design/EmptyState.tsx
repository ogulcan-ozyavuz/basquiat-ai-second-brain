import type { ReactNode } from 'react';
import { NotebookText } from 'lucide-react';
export function EmptyState({
  title,
  children,
  action,
  hint,
  compact,
}: {
  title: string;
  children?: ReactNode;
  action?: ReactNode;
  hint?: ReactNode;
  compact?: boolean;
}) {
  return (
    <div className="mx-auto flex max-w-90 flex-col items-center gap-4 py-8 text-center">
      {!compact && (
        <div className="sky-surface flex h-28 w-40 items-center justify-center rounded-xl">
          <div className="flex h-16 w-20 items-center justify-center rounded-md border border-line bg-surface shadow-e2">
            <NotebookText size={28} strokeWidth={1.75} />
          </div>
        </div>
      )}
      <h2 className="text-title">{title}</h2>
      {children && <div className="text-body text-fg-2">{children}</div>}
      {action}
      {hint && <div className="text-small text-fg-3">{hint}</div>}
    </div>
  );
}
