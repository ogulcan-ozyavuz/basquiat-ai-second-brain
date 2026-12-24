import { useState } from 'react';
import { Search, Maximize2, SlidersHorizontal, Plus, Minus, Scan } from 'lucide-react';
import { IconButton, Popover, Segmented } from '../../design';
import { GraphFilterPopover } from './GraphFilterPopover';
import type { GraphFilters } from './filters';
export function GraphControls({
  mode,
  setMode,
  hasRoot,
  full,
  filters,
  setFilters,
  search,
  setSearch,
  onZoom,
  onFit,
  onExpand,
}: {
  mode: 'local' | 'global';
  setMode: (mode: 'local' | 'global') => void;
  hasRoot: boolean;
  full: boolean;
  filters: GraphFilters;
  setFilters: (filters: GraphFilters) => void;
  search: string;
  setSearch: (value: string) => void;
  onZoom: (factor: number) => void;
  onFit: () => void;
  onExpand: () => void;
}) {
  const [searchOpen, openSearch] = useState(false);
  return (
    <>
      <div className={`${searchOpen && !full ? 'hidden' : 'flex'} absolute left-3 top-3 z-10 items-center gap-2`}>
        <Segmented
          label="Graph mode"
          className={full ? 'ds-tabs-lg' : undefined}
          value={mode}
          onValueChange={(v) => setMode(v as 'local' | 'global')}
          items={[
            { value: 'local', label: 'Local', disabled: !hasRoot },
            { value: 'global', label: 'Global' },
          ]}
        />
        {!full && (
          <Popover
            label="Graph filters"
            trigger={
              <IconButton label="Filter graph" size={32}>
                <SlidersHorizontal size={16} strokeWidth={1.75} />
              </IconButton>
            }
          >
            <div className="w-70">
              <GraphFilterPopover filters={filters} onChange={setFilters} local={mode === 'local'} />
            </div>
          </Popover>
        )}
      </div>
      <div className="absolute right-3 top-3 z-10 flex items-center gap-1">
        {searchOpen && (
          <input
            autoFocus
            aria-label="Search graph"
            placeholder="Search graph…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                setSearch('');
                openSearch(false);
              }
            }}
            className="h-8 w-50 rounded-pill border border-line bg-surface px-3 text-small"
          />
        )}
        <IconButton label="Search graph" variant="ghost" size={32} onClick={() => openSearch((v) => !v)}>
          <Search size={16} strokeWidth={1.75} />
        </IconButton>
        {!full && (
          <IconButton label="Open full graph" variant="ghost" size={32} onClick={onExpand}>
            <Maximize2 size={16} strokeWidth={1.75} />
          </IconButton>
        )}
      </div>
      <div className="absolute bottom-3 right-3 z-10 flex flex-col divide-y divide-line-subtle rounded-pill border border-line bg-surface p-1 shadow-e1">
        {[
          { label: 'Zoom in', icon: Plus, run: () => onZoom(1.25) },
          { label: 'Zoom out', icon: Minus, run: () => onZoom(0.8) },
          { label: 'Fit graph', icon: Scan, run: onFit },
        ].map((a) => (
          <IconButton key={a.label} label={a.label} variant="ghost" size={28} onClick={a.run}>
            <a.icon size={14} strokeWidth={1.75} />
          </IconButton>
        ))}
      </div>
    </>
  );
}
