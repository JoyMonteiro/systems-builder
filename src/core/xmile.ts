import { XMLParser, XMLValidator } from 'fast-xml-parser';
import { v4 as uuid } from 'uuid';
import type { Flow, FlowEnd, Link, Parameter, Polarity, Position, SbModel, Stock } from './model';
import { normaliseName, stripControl } from './names';
import { DECIMAL } from './references';
import { UNIT_TABLE_XML } from './units';

export const VENDOR = 'systems-builder';
const XMLNS = 'http://docs.oasis-open.org/xmile/ns/XMILE/v1.0';
/** Our vendor namespace (prefix `sb`) for what XMILE has no place for, e.g. a parameter's kind. */
export const SB_NS = 'https://github.com/JoyMonteiro/systems-builder';

export type ImportResult =
  | { ok: true; model: SbModel }
  | { ok: false; reason: 'not-xml' | 'not-ours' | 'invalid'; detail: string };

function esc(s: string): string {
  return stripControl(s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

const units = (u: string) => (u === '' ? '' : `<units>${esc(u)}</units>`);

/**
 * Every name="…" holds normaliseName(name), the name the references and the engine use. The name as
 * the student wrote it goes in <sb:name> when it differs.
 */
const nameAttr = (name: string) => `name="${esc(normaliseName(name))}"`;
const displayName = (name: string) => (normaliseName(name) === name ? '' : `<sb:name>${esc(name)}</sb:name>`);

export function toXmile(m: SbModel): string {
  const nameOf = new Map<string, string>();
  for (const n of [...m.stocks, ...m.flows, ...m.parameters]) nameOf.set(n.id, normaliseName(n.name));
  const stockPos = new Map(m.stocks.map((s) => [s.id, s.position]));
  const endPos = (e: FlowEnd): Position => (e.kind === 'stock' ? (stockPos.get(e.stockId) ?? { x: 0, y: 0 }) : e.position);

  const stocks = m.stocks.map((s) => {
    const ins = m.flows.filter((f) => f.to.kind === 'stock' && f.to.stockId === s.id).map((f) => `<inflow>${esc(normaliseName(f.name))}</inflow>`);
    const outs = m.flows.filter((f) => f.from.kind === 'stock' && f.from.stockId === s.id).map((f) => `<outflow>${esc(normaliseName(f.name))}</outflow>`);
    return `<stock ${nameAttr(s.name)}>${displayName(s.name)}<eqn>${esc(s.initial)}</eqn>${ins.join('')}${outs.join('')}${units(s.units)}</stock>`;
  });
  const flows = m.flows.map((f) => `<flow ${nameAttr(f.name)}>${displayName(f.name)}<eqn>${esc(f.equation)}</eqn>${units(f.units)}</flow>`);
  const auxes = m.parameters.map(
    (p) => `<aux ${nameAttr(p.name)}>${displayName(p.name)}<eqn>${esc(p.equation)}</eqn>${units(p.units)}<sb:kind>${p.kind}</sb:kind></aux>`,
  );

  const view: string[] = [];
  for (const s of m.stocks) view.push(`<stock ${nameAttr(s.name)} x="${s.position.x}" y="${s.position.y}"/>`);
  for (const f of m.flows) {
    const a = endPos(f.from);
    const b = endPos(f.to);
    // x/y is the valve, which XMILE requires on a flow (the engine refuses the file without it).
    const valve = `x="${(a.x + b.x) / 2}" y="${(a.y + b.y) / 2}"`;
    view.push(`<flow ${nameAttr(f.name)} ${valve}><pts><pt x="${a.x}" y="${a.y}"/><pt x="${b.x}" y="${b.y}"/></pts></flow>`);
  }
  for (const p of m.parameters) view.push(`<aux ${nameAttr(p.name)} x="${p.position.x}" y="${p.position.y}"/>`);
  m.links.forEach((l, i) => {
    const pol = l.polarity === 'same' ? ' polarity="+"' : l.polarity === 'opposite' ? ' polarity="-"' : '';
    view.push(
      `<connector uid="${i + 1}"${pol}><from>${esc(nameOf.get(l.fromId) ?? '')}</from><to>${esc(nameOf.get(l.toId) ?? '')}</to></connector>`,
    );
  });

  const { start, stop, dt, timeUnits } = m.sim;
  return [
    '<?xml version="1.0" encoding="utf-8"?>',
    `<xmile version="1.0" xmlns="${XMLNS}" xmlns:sb="${SB_NS}">`,
    `<header><name>${esc(m.title)}</name><vendor>${VENDOR}</vendor><product version="0.1.0">${VENDOR}</product></header>`,
    `<sim_specs time_units="${esc(timeUnits)}"><start>${start}</start><stop>${stop}</stop><dt>${dt}</dt></sim_specs>`,
    UNIT_TABLE_XML,
    '<model><variables>',
    ...stocks,
    ...flows,
    ...auxes,
    '</variables><views><view>',
    ...view,
    '</view></views></model>',
    '</xmile>',
    '',
  ].join('\n');
}

// Parsed XML is loosely typed; these helpers read it defensively.
type Node = Record<string, unknown>;
const obj = (v: unknown): Node => (v !== null && typeof v === 'object' && !Array.isArray(v) ? (v as Node) : {});
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : v === undefined ? [] : [v]);
function text(v: unknown): string {
  if (v === undefined || v === null) return '';
  if (typeof v === 'object') return text((v as Node)['#text']);
  return String(v);
}
function num(v: unknown, fallback: number): number {
  const n = Number(text(v));
  return text(v) !== '' && Number.isFinite(n) ? n : fallback;
}

class Invalid extends Error {}

const ARRAYS = new Set(['stock', 'flow', 'aux', 'connector', 'inflow', 'outflow', 'pt']);

export function fromXmile(xml: string): ImportResult {
  try {
    if (typeof xml !== 'string' || xml.trim() === '') return { ok: false, reason: 'not-xml', detail: 'The file is empty.' };
    const v = XMLValidator.validate(xml);
    if (v !== true) return { ok: false, reason: 'not-xml', detail: `Not readable XML: ${v.err.msg} (line ${v.err.line}).` };
    const parser = new XMLParser({
      ignoreAttributes: false,
      attributeNamePrefix: '@_',
      parseTagValue: false,
      parseAttributeValue: false,
      isArray: (name) => ARRAYS.has(name),
    });
    const doc = obj(parser.parse(xml));
    const root = obj(doc.xmile);
    const header = obj(root.header);
    if (text(header.vendor).trim() !== VENDOR) {
      return { ok: false, reason: 'not-ours', detail: 'This file was not made with systems-builder.' };
    }
    return { ok: true, model: readModel(root) };
  } catch (e) {
    return { ok: false, reason: 'invalid', detail: e instanceof Error ? e.message : String(e) };
  }
}

function readModel(root: Node): SbModel {
  if (root.model === undefined) throw new Invalid('The file has no <model>.');
  const model = obj(root.model);
  const vars = obj(model.variables);
  const view = obj(obj(model.views).view);
  const sim = obj(root.sim_specs);

  const attr = (n: Node, a: string) => text(n[`@_${a}`]);
  const pos = (n: Node): Position => ({ x: num(n['@_x'], 0), y: num(n['@_y'], 0) });
  const viewPos = (tag: string) => {
    const map = new Map<string, Node>();
    for (const n of arr(view[tag]).map(obj)) map.set(normaliseName(attr(n, 'name')), n);
    return map;
  };
  const stockView = viewPos('stock');
  const flowView = viewPos('flow');
  const auxView = viewPos('aux');

  // An item's key is normaliseName of its name attribute, which the references use. Its name is the
  // one in <sb:name> if that normalises to the key, else the attribute (older files hold the name as
  // written there).
  const naming = (n: Node) => {
    const attrName = attr(n, 'name');
    const key = normaliseName(attrName);
    const written = text(n['sb:name']);
    return { name: written !== '' && normaliseName(written) === key ? written : attrName, key };
  };
  const idByName = new Map<string, string>();
  const claim = (key: string, id: string) => {
    if (!idByName.has(key)) idByName.set(key, id);
  };

  const stockNodes = arr(vars.stock).map(obj);
  const stocks: Stock[] = stockNodes.map((n) => {
    const { name, key } = naming(n);
    const s: Stock = {
      id: uuid(),
      name,
      units: text(n.units),
      initial: text(n.eqn),
      position: pos(stockView.get(key) ?? {}),
    };
    claim(key, s.id);
    return s;
  });

  const flowNodes = arr(vars.flow).map(obj);
  const flowKeys = new Set(flowNodes.map((n) => normaliseName(attr(n, 'name'))));
  const fromStock = new Map<string, string>();
  const toStock = new Map<string, string>();
  stockNodes.forEach((n, i) => {
    for (const [tag, map] of [['outflow', fromStock], ['inflow', toStock]] as const) {
      for (const f of arr(n[tag])) {
        const key = normaliseName(text(f));
        if (!flowKeys.has(key)) throw new Invalid(`Stock ${stocks[i].name} names a flow "${text(f)}" that does not exist.`);
        map.set(key, stocks[i].id);
      }
    }
  });

  const flows: Flow[] = flowNodes.map((n) => {
    const { name, key } = naming(n);
    const pts = arr(obj(obj(flowView.get(key)).pts).pt).map(obj);
    const end = (stockId: string | undefined, i: number): FlowEnd =>
      stockId ? { kind: 'stock', stockId } : { kind: 'cloud', position: pos(pts[i] ?? {}) };
    const f: Flow = {
      id: uuid(),
      name,
      units: text(n.units),
      equation: text(n.eqn),
      from: end(fromStock.get(key), 0),
      to: end(toStock.get(key), 1),
    };
    claim(key, f.id);
    return f;
  });

  const auxNodes = arr(vars.aux).map(obj);
  const declared = new Map<string, Parameter['kind']>();
  const params = auxNodes.map((n) => {
    const { name, key } = naming(n);
    const p: Parameter = {
      id: uuid(),
      name,
      units: text(n.units),
      kind: 'fixed',
      equation: text(n.eqn),
      position: pos(auxView.get(key) ?? {}),
    };
    const kind = text(n['sb:kind']).trim();
    if (kind === 'fixed' || kind === 'relationship') declared.set(p.id, kind);
    claim(key, p.id);
    return p;
  });

  const links: Link[] = arr(view.connector).map(obj).map((n) => {
    const from = idByName.get(normaliseName(text(n.from)));
    const to = idByName.get(normaliseName(text(n.to)));
    if (!from || !to) throw new Invalid(`A link runs between "${text(n.from)}" and "${text(n.to)}", which are not both in the model.`);
    const p = attr(n, 'polarity');
    const polarity: Polarity = p === '+' ? 'same' : p === '-' ? 'opposite' : 'unset';
    return { id: uuid(), fromId: from, toId: to, polarity };
  });

  // The kind written in <sb:kind>; files without it (older ones) fall back to: linked or not a
  // number means relationship.
  const linked = new Set(links.map((l) => l.toId));
  for (const p of params) {
    const kind = declared.get(p.id);
    if (kind !== undefined) {
      p.kind = kind;
      continue;
    }
    const eq = p.equation.trim();
    const isNumber = eq === '' || (DECIMAL.test(eq) && Number.isFinite(Number(eq)));
    p.kind = !linked.has(p.id) && isNumber ? 'fixed' : 'relationship';
  }

  return {
    id: uuid(),
    title: text(obj(root.header).name).trim() || 'Untitled model',
    stocks,
    flows,
    parameters: params,
    links,
    sim: {
      start: num(sim.start, 0),
      stop: num(sim.stop, 30),
      dt: num(sim.dt, 0.0833333),
      timeUnits: attr(sim, 'time_units') || 'Year',
    },
    updatedAt: new Date().toISOString(),
  };
}
