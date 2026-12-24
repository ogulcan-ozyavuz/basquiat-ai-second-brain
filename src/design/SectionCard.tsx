import { useId, useState, type ReactNode } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { ChevronDown, FileText } from 'lucide-react';
import { cn } from './cn';
export interface SectionCardProps {
  title: string;
  icon?: ReactNode;
  children: ReactNode;
  meta?: ReactNode;
  action?: ReactNode;
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  clamp?: boolean;
  className?: string;
}
export function SectionCard({
  title,
  icon = <FileText size={12} strokeWidth={1.75} />,
  children,
  meta,
  action,
  open: controlled,
  defaultOpen = true,
  onOpenChange,
  clamp,
  className,
}: SectionCardProps) {
  const [local, set] = useState(defaultOpen);
  const [expanded, expand] = useState(false);
  const open = controlled ?? local;
  const id = useId();
  const reduced = useReducedMotion();
  return (
    <section className={cn('overflow-hidden rounded-lg border border-line bg-subtle', className)}>
      <div className="flex items-center pr-4">
        <button
          type="button"
          className="ds-control flex h-12 min-w-0 flex-1 items-center gap-2 rounded-lg px-4 text-left"
          aria-expanded={open}
          aria-controls={id}
          onClick={() => {
            set(!open);
            onOpenChange?.(!open);
          }}
        >
          <span className="inline-flex size-5 shrink-0 items-center justify-center rounded-pill bg-ink text-fg-inverse">
            {icon}
          </span>
          <span className="flex-1 text-heading">{title}</span>
          {meta && <span className="text-small text-fg-3">{meta}</span>}
          <span className="inline-flex size-5.5 items-center justify-center rounded-pill border border-line bg-surface">
            <ChevronDown size={12} strokeWidth={1.75} className={cn('ds-chevron', !open && '-rotate-90')} />
          </span>
        </button>
        {action}
      </div>
      <motion.div
        id={id}
        role="region"
        aria-label={title}
        aria-hidden={!open}
        inert={!open}
        initial={false}
        animate={{ height: open ? 'auto' : 0, opacity: open ? 1 : 0 }}
        transition={{
          height: { duration: reduced ? 0 : 0.24 },
          opacity: { duration: reduced ? 0.12 : 0.24 },
        }}
        className="overflow-hidden"
      >
        <div className="border-t border-line-subtle bg-sunken px-4 pt-3.5 pb-4 text-body text-fg-2">
          <div className={cn('ds-prose', clamp && !expanded && 'line-clamp-6')}>{children}</div>
          {clamp && (
            <button
              type="button"
              onClick={() => expand(!expanded)}
              className="ds-control mt-1 rounded-xs text-label font-semibold text-fg"
            >
              {expanded ? 'Read less' : 'Read more…'}
            </button>
          )}
        </div>
      </motion.div>
    </section>
  );
}
