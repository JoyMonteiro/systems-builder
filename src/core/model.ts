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
