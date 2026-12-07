import { v4 as uuid } from 'uuid';

export type Polarity = 'same' | 'opposite' | 'unset';
export interface Position { x: number; y: number }
export interface Stock { id: string; name: string; units: string; initial: string; position: Position }
export type FlowEnd = { kind: 'stock'; stockId: string } | { kind: 'cloud'; position: Position };
export interface Flow { id: string; name: string; units: string; equation: string; from: FlowEnd; to: FlowEnd }
export type ParameterKind = 'fixed' | 'relationship';
export interface Parameter { id: string; name: string; units: string; kind: ParameterKind; equation: string; position: Position }
export interface Link { id: string; fromId: string; toId: string; polarity: Polarity }
export interface SimSpec { start: number; stop: number; dt: number; timeUnits: string }
export interface SbModel {
  id: string;
  title: string;
  stocks: Stock[];
  flows: Flow[];
  parameters: Parameter[];
  links: Link[];
  sim: SimSpec;
  updatedAt: string;
}

export function emptyModel(title: string): SbModel {
  return {
    id: uuid(),
    title,
    stocks: [],
    flows: [],
    parameters: [],
    links: [],
    sim: { start: 0, stop: 30, dt: 0.0833333, timeUnits: 'Year' },
    updatedAt: new Date().toISOString(),
  };
}

export function nodeById(m: SbModel, id: string): Stock | Flow | Parameter | undefined {
  return m.stocks.find((n) => n.id === id) ?? m.flows.find((n) => n.id === id) ?? m.parameters.find((n) => n.id === id);
}

/**
 * Whether a link's sign means anything. A link from a fixed parameter with nothing linked into it
 * can't be part of a loop, so its sign never names one and is not shown.
 */
export function linkHasSign(m: SbModel, link: Link): boolean {
  const from = m.parameters.find((p) => p.id === link.fromId);
  if (!from || from.kind !== 'fixed') return true;
  return m.links.some((l) => l.toId === from.id);
}

/** Keys that only place things on the canvas or stamp the save: they never change a run. */
const LAYOUT_KEYS = new Set(['position', 'updatedAt']);

function equalIgnoringLayout(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  if (Array.isArray(a) && Array.isArray(b)) {
    return a.length === b.length && a.every((x, i) => equalIgnoringLayout(x, b[i]));
  }
  const ra = a as Record<string, unknown>;
  const rb = b as Record<string, unknown>;
  const keys = (r: Record<string, unknown>) => Object.keys(r).filter((k) => !LAYOUT_KEYS.has(k) && r[k] !== undefined);
  const ka = keys(ra);
  const kb = keys(rb);
  return ka.length === kb.length && ka.every((k) => Object.hasOwn(rb, k) && equalIgnoringLayout(ra[k], rb[k]));
}

/**
 * True when two models would run the same: equal except for where things sit on the canvas (stock,
 * parameter and cloud positions) and `updatedAt`. Key order doesn't matter.
 */
export function sameIgnoringLayout(a: SbModel, b: SbModel): boolean {
  return equalIgnoringLayout(a, b);
}
