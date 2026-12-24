import { Ellipsis } from 'lucide-react';
import type { ReactNode } from 'react';
import type { PaletteKey } from '../../data/types';
import { Avatar, IconButton, Menu } from '../../design';

/** User card pinned to the sidebar bottom (DESIGN §6.1). `menu` items open in a Menu anchored to the card. */
export function UserCard({
  name,
  email,
  color = 'violet',
  menu,
}: {
  name: string;
  email: string;
  color?: PaletteKey;
  menu?: ReactNode;
}) {
  const avatar = (
    <button type="button" aria-label={name + ' account menu'} className="ds-control shrink-0 rounded-pill">
      <Avatar name={name} color={color} size={40} me />
    </button>
  );
  const more = (
    <IconButton label="Account menu">
      <Ellipsis size={18} strokeWidth={1.75} />
    </IconButton>
  );
  return (
    <div className="nt-user-card flex h-14 items-center gap-2 rounded-pill border border-line bg-surface p-2">
      {menu ? <Menu trigger={avatar}>{menu}</Menu> : avatar}
      <div className="nt-rail-hide min-w-0 flex-1">
        <div className="truncate text-heading">{name}</div>
        <div className="truncate text-small text-fg-3">{email}</div>
      </div>
      <span className="nt-rail-hide">{menu ? <Menu trigger={more}>{menu}</Menu> : more}</span>
    </div>
  );
}
