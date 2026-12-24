import type { ReactNode } from 'react';
import { PanelLeft, Search } from 'lucide-react';
import { IconButton, SearchField } from '../../design';
export function Sidebar({
  children,
  user,
  onSearch,
  onToggle,
  collapsed = false,
}: {
  children: ReactNode;
  user?: ReactNode;
  onSearch?: () => void;
  onToggle?: () => void;
  collapsed?: boolean;
}) {
  return (
    <aside className="nt-sidebar" data-collapsed={collapsed}>
      <div className="h-13 shrink-0" data-tauri-drag-region />
      <div className="nt-logo-row flex h-10 shrink-0 items-center gap-2.5">
        <span className="nt-logo" aria-label="Basquiat" />
        <span className="nt-rail-hide flex-1 text-title">Basquiat</span>
        <span className="nt-rail-hide">
          <IconButton label="Collapse sidebar" size={28} variant="ghost" onClick={onToggle}>
            <PanelLeft size={18} strokeWidth={1.75} />
          </IconButton>
        </span>
      </div>
      <div className="nt-search-expanded mt-3 mb-4">
        <SearchField onClick={onSearch} />
      </div>
      <div className="nt-search-rail mt-3 mb-4">
        <IconButton label="Search" onClick={onSearch}>
          <Search size={18} strokeWidth={1.75} />
        </IconButton>
        <IconButton label="Expand sidebar" size={22} variant="ghost" onClick={onToggle}>
          <PanelLeft size={16} strokeWidth={1.75} />
        </IconButton>
      </div>
      <nav aria-label="Main navigation" className="nt-navigation min-h-0 flex-1 overflow-y-auto">
        {children}
      </nav>
      {user && <div className="mt-4 shrink-0">{user}</div>}
    </aside>
  );
}
