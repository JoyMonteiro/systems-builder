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

/** Engine unit words in the unit table's spelling (watt → W, …); other words stay as the engine wrote them. */
const UNIT_ALIASES: Record<string, string> = { watt: 'W', second: 's', joule: 'J' };
function studentUnits(engineUnits: string): string {
  return formatUnits(engineUnits.replace(/\b(watt|second|joule)\b/gi, (w) => UNIT_ALIASES[w.toLowerCase()]));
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
      const detail = issue.cameTo !== undefined ? `It came to ${studentUnits(issue.cameTo)}.` : undefined;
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
      return {
        text:
          units === ''
            ? `This flow fills or drains ${name}. Check the units you gave it.`
            : `This flow fills or drains ${name}, so it must come out in ${formatUnits(units)} per ${m.sim.timeUnits}. Check the units you gave it.`,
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
