import type { ReactNode } from 'react';
export function HeaderBar({
  icon,
  breadcrumb,
  actions,
}: {
  icon?: ReactNode;
  breadcrumb: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <header
      className="nt-header flex shrink-0 items-center justify-between gap-4 border-b border-line bg-surface px-6"
      data-tauri-drag-region
    >
      <div className="flex min-w-0 items-center gap-2.5">
        {icon && (
          <span className="flex size-9 shrink-0 items-center justify-center rounded-pill bg-subtle">{icon}</span>
        )}
        {breadcrumb}
      </div>
      <div className="flex shrink-0 items-center gap-2.5">{actions}</div>
    </header>
  );
}
