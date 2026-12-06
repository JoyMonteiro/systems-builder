export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface ArrowPath {
  /** SVG cubic-bezier path string from source edge to target edge. */
  d: string;
  /** Approx midpoint of the curve, for placing labels / delete badges. */
  mid: { x: number; y: number };
  /** The 75% point along the curve, for polarity badges (§6.11.2). */
  p75: { x: number; y: number };
}

/** Point where the ray from a rect's centre toward (tx,ty) crosses its border. */
export function edgePoint(r: Rect, tx: number, ty: number) {
  const cx = r.x + r.w / 2;
  const cy = r.y + r.h / 2;
  const dx = tx - cx;
  const dy = ty - cy;
  if (dx === 0 && dy === 0) return { x: cx, y: cy };
  const hw = r.w / 2;
  const hh = r.h / 2;
  const scale = 1 / Math.max(Math.abs(dx) / hw, Math.abs(dy) / hh);
  return { x: cx + dx * scale, y: cy + dy * scale };
}

/**
 * Curved Bézier connector between two card rects (§6.3): leaves the source's
 * border and arrives at the target's border, with horizontal control handles
 * so links between left-to-right columns read cleanly.
 */
export function arrowBetween(source: Rect, target: Rect): ArrowPath {
  const sc = { x: source.x + source.w / 2, y: source.y + source.h / 2 };
  const tc = { x: target.x + target.w / 2, y: target.y + target.h / 2 };
  const p0 = edgePoint(source, tc.x, tc.y);
  const p1 = edgePoint(target, sc.x, sc.y);

  const dx = p1.x - p0.x;
  const handle = Math.max(40, Math.abs(dx) * 0.4);
  const c0 = { x: p0.x + Math.sign(dx || 1) * handle, y: p0.y };
  const c1 = { x: p1.x - Math.sign(dx || 1) * handle, y: p1.y };

  // Cubic Bézier midpoint at t = 0.5.
  const mid = {
    x: 0.125 * p0.x + 0.375 * c0.x + 0.375 * c1.x + 0.125 * p1.x,
    y: 0.125 * p0.y + 0.375 * c0.y + 0.375 * c1.y + 0.125 * p1.y,
  };

  // Cubic Bézier 75% point at t = 0.75.
  const p75 = {
    x: 0.015625 * p0.x + 0.140625 * c0.x + 0.421875 * c1.x + 0.421875 * p1.x,
    y: 0.015625 * p0.y + 0.140625 * c0.y + 0.421875 * c1.y + 0.421875 * p1.y,
  };

  return {
    d: `M ${p0.x} ${p0.y} C ${c0.x} ${c0.y} ${c1.x} ${c1.y} ${p1.x} ${p1.y}`,
    mid,
    p75,
  };
}

