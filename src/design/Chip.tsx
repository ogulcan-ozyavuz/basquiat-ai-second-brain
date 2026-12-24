import type { ButtonHTMLAttributes, CSSProperties, ReactNode } from 'react';
import { CalendarClock, Sparkles, X } from 'lucide-react';
import type { PaletteKey, TaskStatus } from '../data/types';
import { cn } from './cn';
import { identityVar } from './identity';
import { StatusDot, statusClasses } from './StatusDot';
export interface ChipProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'color'> {
  variant?: 'person' | 'category' | 'project' | 'more' | 'filter' | 'ai' | 'status' | 'due';
  color?: PaletteKey;
  leading?: ReactNode;
  selected?: boolean;
  status?: TaskStatus;
  overdue?: boolean;
  onRemove?: () => void;
  removeLabel?: string;
}
export function Chip({
  variant = 'category',
  color = 'violet',
  leading,
  selected,
  status = 'todo',
  overdue,
  onRemove,
  removeLabel = 'Remove',
  className,
  children,
  onClick,
  disabled,
  ...props
}: ChipProps) {
  const dot = <span className="size-2 shrink-0 rounded-pill" style={{ background: identityVar(color) }} />;
  const icon =
    leading ??
    (variant === 'category' || variant === 'project' || variant === 'filter' ? (
      dot
    ) : variant === 'ai' ? (
      <Sparkles size={14} strokeWidth={1.75} />
    ) : variant === 'due' ? (
      <CalendarClock size={14} strokeWidth={1.75} />
    ) : variant === 'status' ? (
      <StatusDot status={status} />
    ) : null);
  const classes = cn(
    'ds-chip inline-flex h-7 items-center gap-1.5 whitespace-nowrap rounded-pill px-2.5 text-small font-medium',
    variant === 'status'
      ? statusClasses[status]
      : overdue
        ? statusClasses.blocked
        : variant === 'filter' || variant === 'due'
          ? 'bg-subtle text-fg-2'
          : 'border border-line bg-surface text-fg',
    variant === 'ai' && 'border-dashed border-line-strong',
    selected && 'ds-chip-selected',
    className,
  );
  const content = (
    <>
      {icon}
      {children}
    </>
  );
  const style = { '--identity': identityVar(color), ...props.style } as CSSProperties;
  return (
    // `relative`: the hover-only remove X floats over the chip's end instead of reserving 28px beside it (§5.7).
    <span className="group/chip relative inline-flex items-center">
      {onClick ? (
        <button
          type="button"
          {...props}
          onClick={onClick}
          disabled={disabled}
          aria-pressed={variant === 'filter' ? !!selected : undefined}
          className={cn(classes, 'ds-control')}
          style={style}
        >
          {content}
        </button>
      ) : (
        <span className={classes} style={style}>
          {content}
        </span>
      )}
      {onRemove && (
        <button
          type="button"
          aria-label={removeLabel}
          onClick={onRemove}
          disabled={disabled}
          className="ds-control pointer-events-none absolute top-1/2 right-0.5 inline-flex size-6 -translate-y-1/2 items-center justify-center rounded-pill bg-surface text-fg-2 opacity-0 shadow-e1 group-hover/chip:pointer-events-auto group-hover/chip:opacity-100 focus-visible:pointer-events-auto focus-visible:opacity-100"
        >
          <X size={14} strokeWidth={1.75} />
        </button>
      )}
    </span>
  );
}
