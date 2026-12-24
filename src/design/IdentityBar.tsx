import type { PaletteKey } from '../data/types';
import { identityVar } from './identity';
import { Tooltip } from './Tooltip';
export interface IdentitySegment {
  key: string;
  color: PaletteKey;
  value: number;
  label: string;
}
export function IdentityBar({
  segments,
  onSegmentClick,
}: {
  segments: IdentitySegment[];
  onSegmentClick?: (key: string) => void;
}) {
  const visible = segments.filter((s) => Number.isFinite(s.value) && s.value > 0);
  const total = visible.reduce((n, s) => n + s.value, 0);
  return (
    <div className="flex h-1.5 w-full gap-0.5" aria-label="Identity distribution">
      {visible.map((segment) => {
        const label = segment.label + ' · ' + segment.value + ' (' + Math.round((segment.value / total) * 100) + '%)';
        return (
          <Tooltip content={label} key={segment.key}>
            <button
              type="button"
              aria-label={label}
              onClick={() => onSegmentClick?.(segment.key)}
              className="ds-control min-w-0 rounded-pill"
              style={{ flex: segment.value, background: identityVar(segment.color) }}
            />
          </Tooltip>
        );
      })}
    </div>
  );
}
