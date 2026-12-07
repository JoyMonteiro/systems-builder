import type { Flow, Parameter, SbModel, Stock } from './model';
import { normaliseName } from './names';
import { formatUnits } from './units';

export interface EngineIssue {
  kind: 'units-equation' | 'units-stock' | 'units-operands' | 'equation' | 'other';
  name?: string;
  cameTo?: string;
  raw: string;
}

const VARIABLE = /variable '([^']+)':\s*(.*)$/;

/** Turn one engine `check()` issue into an EngineIssue; null for the summary "units inference warning … involving …". */
export function parseEngineIssue(raw: { severity: string; message: string; variable?: string }): EngineIssue | null {
  const lines = raw.message.split('\n');
  const last = lines[lines.length - 1];
  if (/^units inference warning .* involving /.test(last)) return null;
  const v = VARIABLE.exec(last);
  if (v === null) return { kind: 'other', raw: raw.message };
  const [, name, rest] = v;
  const computes = /the equation computes to units '([^']*)'/.exec(rest);
  if (computes) return { kind: 'units-equation', name, cameTo: computes[1], raw: raw.message };
  if (/expected units '[^']*' to match the units expected by the attached stock/.test(rest)) {
    return { kind: 'units-stock', name, raw: raw.message };
  }
  if (/expected left and right argument units to match/.test(rest)) return { kind: 'units-operands', name, raw: raw.message };
  if (/^error in model/.test(last)) return { kind: 'equation', name, raw: raw.message };
  return { kind: 'other', name, raw: raw.message };
}

/**
 * True for the engine's empty_equation error. It stays kind 'equation' (with the engine text in
 * `raw`); the UI shows an empty equation as "no equation yet", never as an error, so it should
 * drop these or show them that way.
 */
export function isEmptyEquation(issue: EngineIssue): boolean {
  return issue.kind === 'equation' && /:\s*empty_equation\s*$/.test(issue.raw);
}

/** A unit word: a letter or `_`, then letters, decimal digits or `_` (as in `m^2`, `kgCO2`). */
const UNIT_WORD = /[\p{L}_][\p{L}\p{Nd}_]*/gu;
/** The unit table's spelling of the words the engine writes for its units. */
const UNIT_ALIASES = new Map([['watt', 'W'], ['second', 's'], ['joule', 'J']]);

/**
 * Engine units (which the engine lowercases: `watt/k/m^2`) in the student's spelling, formatted for
 * display. Each word becomes the first spelling of it, matched whole and in any case, in the time
 * units and then the units of the stocks, flows and parameters in model order (`k` → `K`, `year` →
 * `Year`); else the unit table's spelling (watt → W, second → s, joule → J); else it stays as the
 * engine wrote it.
 */
function studentUnits(engineUnits: string, m: SbModel): string {
  const spelling = new Map<string, string>();
  const fields = [m.sim.timeUnits, ...[...m.stocks, ...m.flows, ...m.parameters].map((n) => n.units)];
  for (const field of fields) {
    for (const [w] of field.matchAll(UNIT_WORD)) {
      const key = w.toLowerCase();
      if (!spelling.has(key)) spelling.set(key, w);
    }
  }
  return formatUnits(
    engineUnits.replace(UNIT_WORD, (w) => {
      const key = w.toLowerCase();
      return spelling.get(key) ?? UNIT_ALIASES.get(key) ?? w;
    }),
  );
}

export type ModelItem =
  | { type: 'stock'; item: Stock }
  | { type: 'flow'; item: Flow }
  | { type: 'parameter'; item: Parameter };

/**
 * The name the engine knows an item by: normaliseName(name), which toXmile writes in every name="…"
 * and every reference (the engine keeps it as written). With itemForEngineName, the one place that
 * maps engine names (issue `variable`s and result keys) back to model items.
 */
export function engineName(name: string): string {
  return normaliseName(name);
}

export function itemForEngineName(m: SbModel, name: string): ModelItem | undefined {
  const key = name.toLowerCase();
  const s = m.stocks.find((n) => engineName(n.name) === key);
  if (s) return { type: 'stock', item: s };
  const f = m.flows.find((n) => engineName(n.name) === key);
  if (f) return { type: 'flow', item: f };
  const p = m.parameters.find((n) => engineName(n.name) === key);
  if (p) return { type: 'parameter', item: p };
  return undefined;
}

function attachedStock(m: SbModel, issue: EngineIssue, flow: Flow | undefined): Stock | undefined {
  const named = /attached stock (\S+)/.exec(issue.raw)?.[1];
  if (named !== undefined) {
    const hit = itemForEngineName(m, named);
    if (hit?.type === 'stock') return hit.item;
  }
  for (const end of flow ? [flow.to, flow.from] : []) {
    if (end.kind === 'stock') return m.stocks.find((s) => s.id === end.stockId);
  }
  return undefined;
}

export function studentMessage(issue: EngineIssue, m: SbModel): { text: string; detail?: string } {
  const hit = issue.name !== undefined ? itemForEngineName(m, issue.name) : undefined;
  switch (issue.kind) {
    case 'units-equation': {
      const declared = (hit?.item.units ?? '').trim();
      const detail = issue.cameTo !== undefined ? `It came to ${studentUnits(issue.cameTo, m)}.` : undefined;
      const units = formatUnits(declared);
      const text =
        declared === ''
          ? 'This must have units. Give it some.'
          : hit?.type === 'flow'
            ? `This flow must come out in ${units}. It doesn't. Which term is off?`
            : `This must come out in ${units}. It doesn't. Which term is off?`;
      return detail !== undefined ? { text, detail } : { text };
    }
    case 'units-stock': {
      const stock = attachedStock(m, issue, hit?.type === 'flow' ? hit.item : undefined);
      const name = stock?.name ?? 'a stock';
      const units = (stock?.units ?? '').trim();
      const time = m.sim.timeUnits.trim();
      return {
        text:
          units === '' || time === ''
            ? `This flow fills or drains ${name}. Check the units you gave it.`
            : `This flow fills or drains ${name}, so it must come out in ${formatUnits(units)} per ${formatUnits(time)}. Change the units you gave it, or the model's time units.`,
      };
    }
    case 'units-operands':
      return { text: 'Two things added or subtracted here have different units. Which ones?' };
    case 'equation':
      if (isEmptyEquation(issue)) return { text: 'No equation yet.' };
      return { text: "This equation can't be read. Check for a missing bracket or operator." };
    case 'other':
      return { text: "The engine couldn't check this. Check the equation and units." };
  }
}
