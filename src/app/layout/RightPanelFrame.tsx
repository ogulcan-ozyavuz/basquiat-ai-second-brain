import { useEffect, type ReactNode } from 'react';
import { ResizeHandle } from '../../design';

export interface RightPanelFrameProps {
  children: ReactNode;
  width?: number;
  onWidthChange?: (width: number) => void;
  open?: boolean;
  onClose?: () => void;
}

export function RightPanelFrame({ children, width = 440, onWidthChange, open = true, onClose }: RightPanelFrameProps) {
  useEffect(() => {
    if (!open) return;
    const listener = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && window.matchMedia('(max-width: 1279px)').matches) {
        onClose?.();
      }
    };
    window.addEventListener('keydown', listener);
    return () => window.removeEventListener('keydown', listener);
  }, [open, onClose]);

  if (!open) return null;
  return (
    <>
      <button type="button" aria-label="Close right panel" className="nt-panel-backdrop" onClick={onClose} />
      <aside
        aria-label="Note context"
        className="nt-right-panel"
        style={{ width: Math.max(360, Math.min(640, width)) }}
      >
        {onWidthChange && <ResizeHandle value={width} onValueChange={onWidthChange} />}
        <div className="nt-right-panel-content">{children}</div>
      </aside>
    </>
  );
}
