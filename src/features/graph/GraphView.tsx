import { useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import type { PanelContext } from '../../app/context';
import { Button } from '../../design';
import { useGraphData } from './useGraphData';
import { defaultFilters, filterGraph } from './filters';
import { GraphCanvas, type GraphCamera } from './GraphCanvas';
import { GraphControls } from './GraphControls';
import { GraphFilterPopover } from './GraphFilterPopover';
export function GraphView({ context, full = false }: { context?: PanelContext; full?: boolean }) {
  const query = useGraphData(),
    navigate = useNavigate(),
    [params] = useSearchParams();
  const root =
    context?.kind === 'note' ? `note:${context.noteId}` : params.get('note') ? `note:${params.get('note')}` : undefined;
  const [mode, setMode] = useState<'local' | 'global'>(root ? 'local' : 'global'),
    [filters, setFilters] = useState(defaultFilters),
    [search, setSearch] = useState('');
  const camera = useRef<GraphCamera | null>(null),
    scope = context?.kind === 'list' ? context.filter : undefined;
  const graph = useMemo(
    () =>
      query.data
        ? filterGraph(query.data, filters, mode === 'local' ? root : undefined, Date.now(), scope)
        : { nodes: [], edges: [] },
    [query.data, filters, mode, root, scope],
  );
  return (
    <div
      className="relative flex h-full min-h-100 flex-1 overflow-hidden rounded-xl bg-surface"
      style={{
        backgroundImage: 'radial-gradient(circle, var(--color-gray-150) 1px, transparent 1px)',
        backgroundSize: '24px 24px',
      }}
    >
      {full && (
        <aside aria-label="Graph filters" className="z-10 m-4 mr-0 w-60 shrink-0 overflow-auto rounded-xl bg-subtle">
          <GraphFilterPopover filters={filters} onChange={setFilters} local={mode === 'local'} />
        </aside>
      )}
      <div className="relative min-w-0 flex-1">
        <GraphControls
          mode={mode}
          setMode={setMode}
          hasRoot={!!root}
          full={full}
          filters={filters}
          setFilters={setFilters}
          search={search}
          setSearch={setSearch}
          onZoom={(factor) => camera.current?.zoom(factor)}
          onFit={() => camera.current?.fit()}
          onExpand={() => navigate(root ? `/graph?note=${root.slice(5)}` : '/graph')}
        />
        {query.isPending ? (
          <div role="status" className="flex h-full items-center justify-center text-small text-fg-3">
            Loading graph…
          </div>
        ) : query.isError ? (
          <div role="alert" className="p-16">
            Could not load graph. <Button onClick={() => void query.refetch()}>Retry</Button>
          </div>
        ) : graph.nodes.length ? (
          <GraphCanvas
            graph={graph}
            cacheKey={`${mode}:${mode === 'local' ? root : 'all'}:${JSON.stringify(scope ?? {})}`}
            current={mode === 'local' ? root : undefined}
            full={full}
            search={search}
            camera={camera}
          />
        ) : (
          <div className="flex h-full flex-col items-center justify-center gap-2 p-12 text-center">
            <h2 className="text-heading">No connections to show</h2>
            <p className="text-small text-fg-3">Add a note or change your filters to explore connections.</p>
          </div>
        )}
        <div className="pointer-events-none absolute bottom-3 left-3 flex flex-wrap gap-2">
          {(['project', 'person', 'category', 'topic'] as const).map((kind) => {
            const count = graph.nodes.filter((n) => n.kind === kind).length;
            return count ? (
              <span key={kind} className="rounded-pill bg-tag-glass px-3 py-1 text-caption text-white backdrop-blur-sm">
                {kind === 'person' ? '◐' : '●'}{' '}
                {kind === 'person'
                  ? 'People'
                  : kind === 'category'
                    ? 'Categories'
                    : kind === 'project'
                      ? 'Projects'
                      : 'Topics'}{' '}
                {count}
              </span>
            ) : null;
          })}
        </div>
      </div>
    </div>
  );
}
