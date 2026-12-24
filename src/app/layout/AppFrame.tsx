import { useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import './layout.css';

export interface AppFrameProps {
  sidebar: ReactNode;
  header: ReactNode;
  children: ReactNode;
  rightPanel?: ReactNode;
  sidebarCollapsed?: boolean;
  className?: string;
}

export function AppFrame({
  sidebar,
  header,
  children,
  rightPanel,
  sidebarCollapsed = false,
  className = '',
}: AppFrameProps) {
  const [viewportWidth, setViewportWidth] = useState(() => window.innerWidth);
  useEffect(() => {
    const onResize = () => setViewportWidth(window.innerWidth);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);
  // Keep 520px of readable center content plus its 32px gutters.
  // Native window minimums do not constrain CSS pixels at browser zoom.
  const collapsed = sidebarCollapsed || viewportWidth < 264 + 520 + 64;
  return (
    <div
      className={'nt-frame ' + className}
      data-collapsed={collapsed}
      style={{ '--current-sidebar': collapsed ? 'var(--rail-w)' : 'var(--sidebar-w)' } as CSSProperties}
    >
      <div className="nt-sidebar-slot">{sidebar}</div>
      <div className="nt-content-sheet">
        {header}
        <div className="nt-columns">
          <main className="nt-center">{children}</main>
          {rightPanel}
        </div>
      </div>
    </div>
  );
}
