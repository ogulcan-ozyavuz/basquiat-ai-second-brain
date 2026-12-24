import { useRef } from 'react';
export interface ResizeHandleProps {
  value: number;
  onValueChange: (value: number) => void;
  defaultValue?: number;
  min?: number;
  max?: number;
  label?: string;
}
export function ResizeHandle({
  value,
  onValueChange,
  defaultValue = 440,
  min = 360,
  max = 640,
  label = 'Resize right panel',
}: ResizeHandleProps) {
  const drag = useRef<{ x: number; width: number } | null>(null);
  const change = (width: number) => onValueChange(Math.max(min, Math.min(max, width)));
  return (
    <div
      role="separator"
      aria-label={label}
      aria-orientation="vertical"
      aria-valuemin={min}
      aria-valuemax={max}
      aria-valuenow={value}
      tabIndex={0}
      className="ds-resize"
      onDoubleClick={() => change(defaultValue)}
      onKeyDown={(e) => {
        if (['ArrowLeft', 'ArrowRight', 'Home', 'End', 'Enter'].includes(e.key)) {
          e.preventDefault();
          change(
            e.key === 'ArrowLeft'
              ? value + 10
              : e.key === 'ArrowRight'
                ? value - 10
                : e.key === 'Home'
                  ? min
                  : e.key === 'End'
                    ? max
                    : defaultValue,
          );
        }
      }}
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        drag.current = { x: e.clientX, width: value };
        e.currentTarget.setPointerCapture(e.pointerId);
      }}
      onPointerMove={(e) => {
        if (drag.current) change(drag.current.width + drag.current.x - e.clientX);
      }}
      onPointerUp={(e) => {
        drag.current = null;
        e.currentTarget.releasePointerCapture(e.pointerId);
      }}
      onPointerCancel={() => {
        drag.current = null;
      }}
      onLostPointerCapture={() => {
        drag.current = null;
      }}
    />
  );
}
