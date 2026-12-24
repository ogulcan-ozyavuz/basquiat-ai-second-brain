import type { ReactNode, DragEventHandler } from 'react';
import type { PaletteKey } from '../../data/types';
import { Badge, cn, identityVar, Tooltip } from '../../design';

export interface NavItemProps {
  label: string;
  icon?: ReactNode;
  color?: PaletteKey;
  avatar?: ReactNode;
  count?: number;
  active?: boolean;
  href?: string;
  onClick?: () => void;
  contextAction?: ReactNode;
  onDrop?: DragEventHandler<HTMLDivElement>;
  onDragOver?: DragEventHandler<HTMLDivElement>;
}

export function NavItem({
  label,
  icon,
  color,
  avatar,
  count,
  active,
  href,
  onClick,
  contextAction,
  onDrop,
  onDragOver,
}: NavItemProps) {
  const content = (
    <>
      <span
        className={cn(
          'nt-nav-icon inline-flex size-7.5 shrink-0 items-center justify-center rounded-pill',
          active && 'bg-ink text-fg-inverse',
        )}
      >
        {avatar ??
          (color ? (
            <span
              className={cn('size-2 rounded-pill', active && 'ring-1 ring-surface')}
              style={{ background: identityVar(color) }}
            />
          ) : (
            icon
          ))}
      </span>
      <span className="nt-rail-hide min-w-0 flex-1 truncate">{label}</span>
      {count !== undefined && (
        <span className={cn('nt-rail-hide', !!contextAction && 'group-hover/item:invisible')}>
          <Badge variant="subtle">{count}</Badge>
        </span>
      )}
    </>
  );
  const classes = cn(
    'ds-control nt-nav-item flex h-10 w-full min-w-0 items-center gap-2.5 rounded-pill pr-3 pl-1.5 text-left text-label',
    active ? 'bg-pressed font-semibold' : 'hover:bg-hover-on-subtle',
  );
  return (
    <div className="group/item relative" onDrop={onDrop} onDragOver={onDragOver}>
      <Tooltip content={label} side="right">
        {href ? (
          <a
            href={href}
            onClick={onClick}
            aria-label={label}
            aria-current={active ? 'page' : undefined}
            className={classes}
          >
            {content}
          </a>
        ) : (
          <button
            type="button"
            onClick={onClick}
            aria-label={label}
            aria-current={active ? 'page' : undefined}
            className={classes}
          >
            {content}
          </button>
        )}
      </Tooltip>
      {contextAction && (
        <div className="nt-rail-hide absolute top-1.5 right-1.5 opacity-0 group-hover/item:opacity-100 focus-within:opacity-100">
          {contextAction}
        </div>
      )}
    </div>
  );
}
