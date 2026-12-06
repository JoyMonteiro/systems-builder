import type { Loop } from '../../core/loops';
import type { FlowEnd, Position, SbModel } from '../../core/model';
import { edgePoint, type ArrowPath, type Rect } from '../../utils/arrowGeometry';

/** Model positions are centres; sizes come from the rendered nodes (with these defaults until measured). */
export interface Size { w: number; h: number }
export const DEFAULT_STOCK_SIZE: Size = { w: 120, h: 56 };
export const DEFAULT_PARAMETER_SIZE: Size = { w: 80, h: 28 };
export const CLOUD_SIZE: Size = { w: 40, h: 26 };
export const VALVE_R = 9;
const HEAD_LEN = 14;
const HEAD_HALF_WIDTH = 10;

export const rectAt = (c: Position, s: Size): Rect => ({ x: c.x - s.w / 2, y: c.y - s.h / 2, w: s.w, h: s.h });
export const centreOf = (r: Rect): Position => ({ x: r.x + r.w / 2, y: r.y + r.h / 2 });

/** The rect a flow end occupies: its stock's box, or the cloud glyph. Null if the stock is missing. */
export function endRect(m: SbModel, end: FlowEnd, sizes: Record<string, Size>): Rect | null {
  if (end.kind === 'cloud') return rectAt(end.position, CLOUD_SIZE);
  const s = m.stocks.find((x) => x.id === end.stockId);
  return s ? rectAt(s.position, sizes[s.id] ?? DEFAULT_STOCK_SIZE) : null;
}

export interface FlowShape {
  /** Where the pipe leaves the source's border. */
  start: Position;
  /** Where the pipe stops, at the base of the arrowhead. */
  end: Position;
  /** The arrowhead's point, on the target's border. */
  tip: Position;
  /** SVG polygon points of the arrowhead ('' when the ends coincide). */
  head: string;
  /** The valve sits halfway between start and tip. */
  valve: Position;
  /** Where the flow's name goes: below the valve for a level flow, to its right for a steep one. */
  label: { x: number; y: number; anchor: 'middle' | 'start' };
}

export function flowShape(from: Rect, to: Rect): FlowShape {
  const fc = centreOf(from);
  const tc = centreOf(to);
  const start = edgePoint(from, tc.x, tc.y);
  const tip = edgePoint(to, fc.x, fc.y);
  const dx = tip.x - start.x;
  const dy = tip.y - start.y;
  const len = Math.hypot(dx, dy);
  const valve = { x: (start.x + tip.x) / 2, y: (start.y + tip.y) / 2 };
  const label =
    Math.abs(dx) >= Math.abs(dy)
      ? { x: valve.x, y: valve.y + VALVE_R + 14, anchor: 'middle' as const }
      : { x: valve.x + VALVE_R + 6, y: valve.y + 4, anchor: 'start' as const };
  if (len === 0) return { start, end: tip, tip, head: '', valve, label };
  const ux = dx / len;
  const uy = dy / len;
  const back = Math.min(HEAD_LEN, len / 2);
  const end = { x: tip.x - ux * back, y: tip.y - uy * back };
  const l = { x: end.x - uy * HEAD_HALF_WIDTH, y: end.y + ux * HEAD_HALF_WIDTH };
  const r = { x: end.x + uy * HEAD_HALF_WIDTH, y: end.y - ux * HEAD_HALF_WIDTH };
  const head = `${tip.x},${tip.y} ${l.x},${l.y} ${r.x},${r.y}`;
  return { start, end, tip, head, valve, label };
}

/** A link into a flow ends at its valve. */
export const valveRect = (valve: Position): Rect => rectAt(valve, { w: 2 * VALVE_R + 4, h: 2 * VALVE_R + 4 });

/** Size of the drawing area: at least `min`, and large enough to hold every item with a margin. */
export function diagramSize(m: SbModel, sizes: Record<string, Size>, min: Size = { w: 1600, h: 1000 }): Size {
  let w = min.w;
  let h = min.h;
  const grow = (c: Position, s: Size) => {
    w = Math.max(w, c.x + s.w / 2 + 240);
    h = Math.max(h, c.y + s.h / 2 + 160);
  };
  for (const s of m.stocks) grow(s.position, sizes[s.id] ?? DEFAULT_STOCK_SIZE);
  for (const p of m.parameters) grow(p.position, sizes[p.id] ?? DEFAULT_PARAMETER_SIZE);
  for (const f of m.flows) for (const e of [f.from, f.to]) if (e.kind === 'cloud') grow(e.position, CLOUD_SIZE);
  return { w, h };
}

/** Which nodes and which drawn links belong to a loop (links by consecutive members, closing the cycle). */
export function loopParts(loop: Loop | undefined): { nodes: Set<string>; hasLink: (fromId: string, toId: string) => boolean } | null {
  if (!loop) return null;
  const ids = loop.nodeIds;
  const pairs = new Set(ids.map((id, i) => `${id}\u0000${ids[(i + 1) % ids.length]}`));
  return { nodes: new Set(ids), hasLink: (fromId, toId) => pairs.has(`${fromId}\u0000${toId}`) };
}

/** Current position of a draggable thing: a stock or parameter id, or `flowId:from` / `flowId:to` for a cloud end. */
export function positionOf(m: SbModel, key: string): Position | null {
  const end = /^(.*):(from|to)$/.exec(key);
  if (end) {
    const f = m.flows.find((x) => x.id === end[1]);
    const e = f?.[end[2] as 'from' | 'to'];
    return e?.kind === 'cloud' ? e.position : null;
  }
  return m.stocks.find((x) => x.id === key)?.position ?? m.parameters.find((x) => x.id === key)?.position ?? null;
}

/**
 * A link bowed to one side of the straight line (upward, or rightward when vertical), for a
 * link from a stock into its own flow's valve, whose straight path would lie along the pipe.
 */
export function bowedArrow(source: Rect, target: Rect): ArrowPath {
  const sc = centreOf(source);
  const tc = centreOf(target);
  const dx = tc.x - sc.x;
  const dy = tc.y - sc.y;
  const len = Math.hypot(dx, dy) || 1;
  let n = { x: -dy / len, y: dx / len };
  if (n.y > 0 || (n.y === 0 && n.x < 0)) n = { x: -n.x, y: -n.y };
  const bow = Math.max(40, 0.35 * len);
  const c = { x: (sc.x + tc.x) / 2 + n.x * bow, y: (sc.y + tc.y) / 2 + n.y * bow };
  const p0 = edgePoint(source, c.x, c.y);
  const p1 = edgePoint(target, c.x, c.y);
  const at = (t: number) => ({
    x: (1 - t) ** 2 * p0.x + 2 * t * (1 - t) * c.x + t ** 2 * p1.x,
    y: (1 - t) ** 2 * p0.y + 2 * t * (1 - t) * c.y + t ** 2 * p1.y,
  });
  return { d: `M ${p0.x} ${p0.y} Q ${c.x} ${c.y} ${p1.x} ${p1.y}`, mid: at(0.5), p75: at(0.75) };
}

/**
 * The model with one draggable thing (key as in positionOf) at a new position — the canvas
 * draws this during a drag and writes to the store only when the drag ends.
 */
export function withPosition(m: SbModel, key: string, position: Position): SbModel {
  const end = /^(.*):(from|to)$/.exec(key);
  if (end) {
    const side = end[2] as 'from' | 'to';
    return {
      ...m,
      flows: m.flows.map((f) => (f.id === end[1] && f[side].kind === 'cloud' ? { ...f, [side]: { kind: 'cloud', position } } : f)),
    };
  }
  return {
    ...m,
    stocks: m.stocks.map((s) => (s.id === key ? { ...s, position } : s)),
    parameters: m.parameters.map((p) => (p.id === key ? { ...p, position } : p)),
  };
}
