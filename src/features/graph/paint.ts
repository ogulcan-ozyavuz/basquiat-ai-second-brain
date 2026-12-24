import { PALETTE, type GraphNode, type GraphNodeKind } from '../../data/types';
export type PositionedNode = GraphNode & { x?: number; y?: number; vx?: number; vy?: number; fx?: number; fy?: number };
export function nodeRadius(n: GraphNode): number {
  switch (n.kind) {
    case 'note':
      return n.pinned ? 4.5 : 3.5;
    case 'project':
      return Math.min(26, 8 + 2.2 * Math.sqrt(n.weight));
    case 'person':
      return Math.min(20, 7 + 1.6 * Math.sqrt(n.weight));
    case 'category':
      return Math.min(24, 10 + 1.8 * Math.sqrt(n.weight));
    case 'topic':
      return 4;
  }
}
export function labelVisible(kind: GraphNodeKind, zoom: number, hover: boolean, count: number): boolean {
  if (kind === 'note') return count <= 1500 && (zoom >= 1.6 || hover);
  if (kind === 'person') return hover || zoom >= 1.2;
  return true;
}
export function readPaintTokens() {
  const style = getComputedStyle(document.documentElement);
  const get = (name: string) => style.getPropertyValue(name).trim();
  return {
    colors: Object.fromEntries(PALETTE.map((c) => [c, get(`--color-id-${c}`)])),
    white: get('--color-white'),
    ink: get('--color-ink'),
    text: get('--color-fg-2'),
    muted: get('--color-fg-3'),
    edge: get('--color-gray-250'),
    wiki: get('--color-gray-400'),
    topic: get('--color-gray-300'),
    glass: get('--color-tag-glass'),
    font: get('--font-sans'),
    amber: get('--color-id-amber'),
  };
}
export interface PaintTokens {
  colors: Record<string, string>;
  white: string;
  ink: string;
  text: string;
  muted: string;
  edge: string;
  wiki: string;
  topic: string;
  glass: string;
  font: string;
  amber: string;
}
export function paintNode(
  n: PositionedNode,
  ctx: CanvasRenderingContext2D,
  zoom: number,
  t: PaintTokens,
  options: { count: number; hover: boolean; opacity: number; current: boolean; matched: boolean },
) {
  const x = n.x ?? 0,
    y = n.y ?? 0,
    r = nodeRadius(n),
    color = n.color ? t.colors[n.color]! : t.topic;
  ctx.save();
  ctx.globalAlpha = options.opacity;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = n.kind === 'person' ? t.white : color;
  if (n.kind === 'category') ctx.globalAlpha *= 0.2;
  ctx.fill();
  ctx.globalAlpha = options.opacity;
  if (n.kind === 'project' || n.kind === 'person' || n.kind === 'category') {
    ctx.strokeStyle = n.kind === 'project' ? t.white : n.kind === 'person' ? t.ink : color;
    ctx.lineWidth = n.kind === 'project' ? 2.5 : n.kind === 'person' ? 1.5 : 2;
    ctx.stroke();
  }
  const ring = (radius: number, color: string, width: number) => {
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.stroke();
  };
  if (options.current) {
    // Screen-sized rings (DESIGN §10.1: 2px white + 1.5px ink at radius 6) so they stay visible when zoomed out.
    const inner = Math.max(r + 2 / zoom, 6 / zoom);
    ring(inner, t.white, 2 / zoom);
    ring(inner + 1.75 / zoom, t.ink, 1.5 / zoom);
  }
  if (options.matched) ring(r + 3 / zoom, t.amber, 2 / zoom);
  if (n.kind === 'person') {
    ctx.font = `600 ${r * 0.8}px ${t.font}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = t.ink;
    ctx.fillText(
      n.label
        .split(/\s+/)
        .map((p) => p[0])
        .slice(0, 2)
        .join(''),
      x,
      y,
    );
  }
  const labelled = labelVisible(n.kind, zoom, options.hover || options.matched, options.count);
  if (labelled && (n.kind === 'note' || n.kind === 'topic')) {
    ctx.font = `500 ${12 / zoom}px ${t.font}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = n.kind === 'topic' ? t.muted : t.text;
    ctx.fillText(
      n.kind === 'topic' ? `#${n.label}` : n.label.length > 24 ? `${n.label.slice(0, 23)}…` : n.label,
      x,
      y + r + 10 / zoom,
    );
  }
  ctx.restore();
}

export const isHub = (n: GraphNode) => n.kind === 'project' || n.kind === 'person' || n.kind === 'category';

export interface LabelRect {
  x: number;
  y: number;
  w: number;
  h: number;
}
const overlaps = (a: LabelRect, b: LabelRect) =>
  a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

/**
 * Dark glass hub tag (DESIGN §3.1.5, §10.1). Drawn in a pass after all nodes (onRenderFramePost) so no node
 * painted later can cover a hub's label. Tags never stack (§10.1 "readable"): above the hub first, then
 * below; if both collide with `placed` (earlier tags and hub discs) the tag is skipped unless `force`
 * (hovered). Returns the rect it used, or null when skipped.
 */
export function paintHubLabel(
  n: PositionedNode,
  ctx: CanvasRenderingContext2D,
  zoom: number,
  t: PaintTokens,
  opacity: number,
  placed: LabelRect[] = [],
  force = false,
): LabelRect | null {
  const x = n.x ?? 0,
    y = n.y ?? 0,
    r = nodeRadius(n),
    color = n.color ? t.colors[n.color]! : t.topic;
  ctx.save();
  ctx.font = `500 ${12 / zoom}px ${t.font}`;
  const label = `${n.label}  ${n.weight}`,
    w = ctx.measureText(label).width + 30 / zoom,
    h = 24 / zoom;
  const candidates = [y - r - 30 / zoom, y + r + 6 / zoom].map((top) => ({ x: x - w / 2, y: top, w, h }));
  const rect = candidates.find((c) => !placed.some((p) => overlaps(c, p))) ?? (force ? candidates[0]! : null);
  if (!rect) {
    ctx.restore();
    return null;
  }
  const top = rect.y;
  ctx.globalAlpha = opacity;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = t.glass;
  ctx.beginPath();
  ctx.roundRect(x - w / 2, top, w, h, h / 2);
  ctx.fill();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x - w / 2 + 12 / zoom, top + h / 2, 4 / zoom, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = t.white;
  ctx.lineWidth = 1.5 / zoom;
  ctx.stroke();
  ctx.fillStyle = t.white;
  ctx.fillText(label, x + 6 / zoom, top + h / 2);
  ctx.restore();
  return rect;
}
