import { useId, useState, type ReactNode } from 'react';
import { ChevronDown, Plus } from 'lucide-react';
import { IconButton } from '../../design';
export function NavSection({
  title,
  children,
  open: controlled,
  defaultOpen = true,
  onOpenChange,
  onAdd,
  empty,
}: {
  title: string;
  children: ReactNode;
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  onAdd?: () => void;
  empty?: boolean;
}) {
  const [local, set] = useState(defaultOpen);
  const open = controlled ?? local;
  const id = useId();
  return (
    <section className="nt-nav-section group/section mb-4">
      <div className="nt-section-heading flex h-8 items-center gap-2">
        <button
          type="button"
          aria-expanded={open}
          aria-controls={id}
          onClick={() => {
            set(!open);
            onOpenChange?.(!open);
          }}
          className="ds-control flex flex-1 items-center gap-2 rounded-pill text-left font-mono text-mono-label text-fg-3"
        >
          <span className="inline-flex size-5 items-center justify-center rounded-pill border border-line bg-surface">
            <ChevronDown size={12} strokeWidth={1.75} className={'ds-chevron ' + (open ? '' : '-rotate-90')} />
          </span>
          {title}
        </button>
        {onAdd && (
          <span className={empty ? '' : 'opacity-0 group-hover/section:opacity-100 focus-within:opacity-100'}>
            <IconButton label={'Add to ' + title.toLowerCase()} size={22} variant="ghost" onClick={onAdd}>
              <Plus size={14} strokeWidth={1.75} />
            </IconButton>
          </span>
        )}
      </div>
      <div className="nt-rail-divider" />
      {open && (
        <div id={id} className="space-y-1">
          {children}
        </div>
      )}
    </section>
  );
}
