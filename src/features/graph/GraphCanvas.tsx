import { useEffect, useMemo, useRef, useState } from 'react';
import ForceGraph, { type ForceGraphMethods, type LinkObject } from 'react-force-graph-2d';
import { useNavigate } from 'react-router';
import type { GraphData, GraphEdge, GraphNode } from '../../data/types';
import { normalizeForSearch } from '../../lib/normalize';
import {
  isHub,
  labelVisible,
  nodeRadius,
  paintHubLabel,
  paintNode,
  readPaintTokens,
  type LabelRect,
  type PositionedNode,
} from './paint';
import { NodePreviewCard } from './NodePreviewCard';
export interface GraphCamera {
  zoom: (factor: number) => void;
  fit: () => void;
}
const positions = new Map<string, Map<string, { x: number; y: number }>>();
/** Grid broad-phase keeps collision work near-linear for ordinary graph layouts. */
function collision(nodes: PositionedNode[]) {
  return () => {
    const grid = new Map<string, PositionedNode[]>(),
      cell = 60;
    for (const n of nodes) {
      const x = n.x ?? 0,
        y = n.y ?? 0,
        cx = Math.floor(x / cell),
        cy = Math.floor(y / cell);
      for (let dx = -1; dx <= 1; dx++)
        for (let dy = -1; dy <= 1; dy++)
          for (const other of grid.get(`${cx + dx},${cy + dy}`) ?? []) {
            const vx = x - (other.x ?? 0),
              vy = y - (other.y ?? 0),
              distance = Math.hypot(vx, vy) || 0.01,
              min = nodeRadius(n) + nodeRadius(other) + 4;
            if (distance < min) {
              const amount = ((min - distance) / distance) * 0.25;
              n.vx = (n.vx ?? 0) + (vx || 0.01) * amount;
              n.vy = (n.vy ?? 0) + vy * amount;
              other.vx = (other.vx ?? 0) - (vx || 0.01) * amount;
              other.vy = (other.vy ?? 0) - vy * amount;
            }
          }
      const key = `${cx},${cy}`,
        bucket = grid.get(key);
      if (bucket) bucket.push(n);
      else grid.set(key, [n]);
    }
  };
}
export function GraphCanvas({
  graph,
  cacheKey,
  current,
  full,
  search,
  camera,
}: {
  graph: GraphData;
  cacheKey: string;
  current?: string;
  full: boolean;
  search: string;
  camera: React.RefObject<GraphCamera | null>;
}) {
  const navigate = useNavigate(),
    host = useRef<HTMLDivElement>(null),
    api = useRef<ForceGraphMethods<PositionedNode, GraphEdge> | undefined>(undefined);
  const [size, setSize] = useState({ width: 400, height: 600 }),
    [tokens, setTokens] = useState(readPaintTokens),
    [hover, setHover] = useState<string | null>(null),
    [preview, setPreview] = useState<{ id: string; x: number; y: number } | null>(null),
    [keyboard, setKeyboard] = useState(-1);
  const sizeRef = useRef(size);
  sizeRef.current = size;
  const data = useMemo(() => {
    const cached = positions.get(cacheKey);
    return {
      nodes: graph.nodes.map((n) => ({ ...n, ...cached?.get(n.id) })),
      links: graph.edges.map((e) => ({ ...e })),
      restored: !!cached && graph.nodes.every((n) => cached.has(n.id)),
    };
  }, [graph, cacheKey]);
  const [fading, setFading] = useState(false);
  const fade = useRef({
    start: 0,
    duration: 180,
    values: new Map<string | GraphEdge, number>(),
    from: new Map<string | GraphEdge, number>(),
  });
  useEffect(() => {
    fade.current.from = new Map(fade.current.values);
    fade.current.start = performance.now();
    fade.current.duration =
      parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--dur-base')) || 180;
    setFading(true);
    const timer = setTimeout(() => setFading(false), fade.current.duration);
    return () => clearTimeout(timer);
  }, [hover]);
  const matches = useMemo(() => {
    const term = normalizeForSearch(search.trim());
    return new Set(term ? graph.nodes.filter((n) => normalizeForSearch(n.label).includes(term)).map((n) => n.id) : []);
  }, [graph, search]);
  const neighbors = useMemo(() => {
    const ids = new Set<string>();
    if (hover) {
      ids.add(hover);
      for (const edge of graph.edges) {
        if (edge.source === hover) ids.add(edge.target);
        if (edge.target === hover) ids.add(edge.source);
      }
    }
    return ids;
  }, [graph, hover]);
  const hubs = useMemo(() => data.nodes.filter((n) => n.kind !== 'note' && n.kind !== 'topic'), [data]);
  const save = () => {
    positions.set(
      cacheKey,
      new Map(
        data.nodes.filter((n) => Number.isFinite(n.x) && Number.isFinite(n.y)).map((n) => [n.id, { x: n.x!, y: n.y! }]),
      ),
    );
    if (positions.size > 30) positions.delete(positions.keys().next().value!);
  };
  useEffect(() => {
    const element = host.current!;
    const observer = new ResizeObserver(([entry]) => {
      if (entry) setSize({ width: entry.contentRect.width, height: entry.contentRect.height });
    });
    observer.observe(element);
    const theme = new MutationObserver(() => setTokens(readPaintTokens()));
    theme.observe(document.documentElement, { attributes: true, attributeFilter: ['class', 'style', 'data-theme'] });
    return () => {
      observer.disconnect();
      theme.disconnect();
    };
  }, []);
  useEffect(() => {
    const instance = api.current;
    if (!instance) return;
    instance.d3Force('charge')?.strength((n: PositionedNode) => (n.kind === 'note' ? -38 : -140));
    instance
      .d3Force('link')
      ?.distance((edge: LinkObject<PositionedNode, GraphEdge>) =>
        ['wikilink', 'ai', 'manual'].includes(edge.kind) ? 60 : 34,
      );
    instance.d3Force('collide', collision(data.nodes));
    // 80px keeps nodes clear of the floating controls (top) and legend (bottom), DESIGN §10.1.
    const PAD = 80;
    const fit = () => {
      instance.zoomToFit(0, PAD);
      // A fit must not turn the default overview into a wall of note labels.
      if (instance.zoom() > 1.2) instance.zoom(1.2, 0);
    };
    camera.current = { zoom: (factor) => instance.zoom(instance.zoom() * factor, 240), fit };
    const timer = window.setTimeout(() => {
      const root = current ? data.nodes.find((n) => n.id === current) : undefined;
      if (!root || !Number.isFinite(root.x) || !Number.isFinite(root.y)) return fit();
      // §10.1: centre the current note, and zoom so its whole neighbourhood fits around that centre.
      let dx = 1,
        dy = 1;
      for (const n of data.nodes as PositionedNode[]) {
        dx = Math.max(dx, Math.abs((n.x ?? 0) - root.x!) + nodeRadius(n));
        dy = Math.max(dy, Math.abs((n.y ?? 0) - root.y!) + nodeRadius(n));
      }
      const { width, height } = sizeRef.current;
      const zoom = Math.min(1.2, (width / 2 - PAD) / dx, (height / 2 - PAD) / dy);
      instance.centerAt(root.x, root.y, 400);
      instance.zoom(Math.max(0.15, zoom), 400);
    }, 600);
    return () => {
      clearTimeout(timer);
      save();
      camera.current = null;
    };
  }, [data, cacheKey, current, camera]);
  useEffect(() => {
    const instance = api.current;
    if (!instance || !matches.size) return;
    const bounds = instance.getGraphBbox((n) => matches.has(n.id));
    if (!bounds) return;
    instance.centerAt((bounds.x[0] + bounds.x[1]) / 2, (bounds.y[0] + bounds.y[1]) / 2, 400);
    instance.zoom(
      Math.max(
        0.15,
        Math.min(
          1.4, // below the 1.6 note-label threshold: only matches get labels, not every note in view
          (size.width - 160) / Math.max(1, bounds.x[1] - bounds.x[0]),
          (size.height - 160) / Math.max(1, bounds.y[1] - bounds.y[0]),
        ),
      ),
      400,
    );
  }, [matches, size]);
  const open = (node: GraphNode, event?: MouseEvent) => {
    if (node.kind === 'note' && (full || event?.metaKey)) {
      const point = api.current?.graph2ScreenCoords((node as PositionedNode).x ?? 0, (node as PositionedNode).y ?? 0);
      setPreview({
        id: node.entityId,
        x: Math.max(12, Math.min(size.width - 332, (point?.x ?? 0) + 20)),
        y: Math.max(56, Math.min(size.height - 260, point?.y ?? 0)),
      });
    } else if (node.kind !== 'topic') navigate(`/${node.kind}/${node.entityId}`);
  };
  return (
    <div
      ref={host}
      className="relative h-full min-h-80 w-full overflow-hidden"
      tabIndex={0}
      role="group"
      aria-label="Knowledge graph. Tab cycles hubs, Enter opens. Escape leaves hub navigation."
      onKeyDown={(event) => {
        if (event.target !== event.currentTarget) return;
        if (event.key === 'Tab' && hubs.length) {
          const next = keyboard + (event.shiftKey ? -1 : 1);
          if (next >= 0 && next < hubs.length) {
            event.preventDefault();
            setKeyboard(next);
            setHover(hubs[next]!.id);
            api.current?.centerAt(hubs[next]!.x ?? 0, hubs[next]!.y ?? 0, 240);
          } else {
            setKeyboard(-1);
            setHover(null);
          }
        }
        if (event.key === 'Enter' && hubs[keyboard]) open(hubs[keyboard]!);
        if (event.key === 'Escape') {
          setKeyboard(-1);
          setHover(null);
          setPreview(null);
        }
      }}
    >
      <div aria-hidden="true">
        <ForceGraph
          ref={api}
          width={size.width}
          height={size.height}
          graphData={data}
          nodeLabel={() => ''}
          backgroundColor="transparent"
          minZoom={0.15}
          maxZoom={5}
          d3AlphaDecay={0.03}
          d3VelocityDecay={0.35}
          cooldownTime={data.restored ? 0 : 4000}
          onEngineStop={save}
          nodePointerAreaPaint={(n, color, ctx) => {
            ctx.fillStyle = color;
            ctx.beginPath();
            ctx.arc(n.x ?? 0, n.y ?? 0, Math.max(6, nodeRadius(n)), 0, Math.PI * 2);
            ctx.fill();
          }}
          nodeCanvasObject={(n, ctx, zoom) => {
            const target = hover && !neighbors.has(n.id) ? 0.12 : 1;
            const progress = Math.min(1, (performance.now() - fade.current.start) / fade.current.duration);
            const opacity = (fade.current.from.get(n.id) ?? 1) * (1 - progress) + target * progress;
            fade.current.values.set(n.id, opacity);
            paintNode(n, ctx, zoom, tokens, {
              count: data.nodes.length,
              hover: hover === n.id,
              opacity,
              current: n.id === current,
              matched: matches.has(n.id),
            });
          }}
          onRenderFramePost={(ctx, zoom) => {
            const nodes = data.nodes as PositionedNode[];
            // Other hubs' discs are obstacles; the hovered hub labels first, then the heaviest hubs win the space.
            const discs = nodes.filter(isHub).map((n) => {
              const r = nodeRadius(n);
              return { id: n.id, rect: { x: (n.x ?? 0) - r, y: (n.y ?? 0) - r, w: r * 2, h: r * 2 } };
            });
            const labels: LabelRect[] = [];
            const hubs = nodes
              .filter((n) => isHub(n) && labelVisible(n.kind, zoom, hover === n.id, nodes.length))
              .sort((a, b) => Number(b.id === hover) - Number(a.id === hover) || b.weight - a.weight);
            for (const n of hubs) {
              const obstacles = [...labels, ...discs.filter((d) => d.id !== n.id).map((d) => d.rect)];
              const opacity = fade.current.values.get(n.id) ?? 1;
              const rect = paintHubLabel(n, ctx, zoom, tokens, opacity, obstacles, hover === n.id);
              if (rect) labels.push(rect);
            }
          }}
          autoPauseRedraw={!fading}
          linkCanvasObject={(edge, ctx, zoom) => {
            const source = edge.source as unknown as PositionedNode,
              target = edge.target as unknown as PositionedNode;
            if (typeof source !== 'object' || typeof target !== 'object') return;
            const highlighted = source.id === hover || target.id === hover;
            const targetOpacity = hover && !highlighted ? 0.06 : edge.kind === 'wikilink' ? 0.9 : 0.8;
            const progress = Math.min(1, (performance.now() - fade.current.start) / fade.current.duration);
            const opacity = (fade.current.from.get(edge) ?? targetOpacity) * (1 - progress) + targetOpacity * progress;
            if (data.nodes.length <= 1500) fade.current.values.set(edge, opacity);
            ctx.save();
            ctx.globalAlpha = data.nodes.length > 1500 ? 1 : opacity;
            ctx.strokeStyle = highlighted
              ? tokens.ink
              : edge.kind === 'wikilink'
                ? tokens.wiki
                : edge.kind === 'ai'
                  ? tokens.topic
                  : tokens.edge;
            ctx.lineWidth = (highlighted || ['wikilink', 'ai', 'manual'].includes(edge.kind) ? 1 : 0.75) / zoom;
            if (edge.kind === 'ai') ctx.setLineDash([3 / zoom, 3 / zoom]);
            ctx.beginPath();
            ctx.moveTo(source.x ?? 0, source.y ?? 0);
            ctx.lineTo(target.x ?? 0, target.y ?? 0);
            ctx.stroke();
            ctx.setLineDash([]);
            if (edge.kind === 'wikilink') {
              const sx = source.x ?? 0,
                sy = source.y ?? 0,
                dx = (target.x ?? 0) - sx,
                dy = (target.y ?? 0) - sy,
                angle = Math.atan2(dy, dx),
                x = sx + dx * 0.9,
                y = sy + dy * 0.9;
              ctx.fillStyle = ctx.strokeStyle;
              ctx.beginPath();
              ctx.moveTo(x, y);
              ctx.lineTo(x - (3 / zoom) * Math.cos(angle - 0.5), y - (3 / zoom) * Math.sin(angle - 0.5));
              ctx.lineTo(x - (3 / zoom) * Math.cos(angle + 0.5), y - (3 / zoom) * Math.sin(angle + 0.5));
              ctx.fill();
            }
            ctx.restore();
          }}
          onNodeHover={(node) => setHover(node?.id ?? null)}
          onNodeClick={open}
          onNodeDrag={(node) => {
            node.fx = node.x;
            node.fy = node.y;
          }}
          onNodeDragEnd={(node) => {
            delete node.fx;
            delete node.fy;
            save();
          }}
          onBackgroundClick={() => setPreview(null)}
        />
      </div>
      <span className="sr-only" aria-live="polite">
        {keyboard >= 0 ? hubs[keyboard]?.label : ''}
      </span>
      {preview && (
        <div className="absolute z-20" style={{ left: preview.x, top: preview.y }}>
          <NodePreviewCard noteId={preview.id} onClose={() => setPreview(null)} />
        </div>
      )}
    </div>
  );
}
