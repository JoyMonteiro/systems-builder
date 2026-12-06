import type { SbModel } from './model';
import { nameIssues, normaliseName } from './names';
import { isNumberText } from './references';

/**
 * Why the model can't run yet, in a fixed order: stocks, then names, then items in model order, then
 * sim specs. Empty when runnable.
 *
 * Names: an unnamed item is said once ("An item has no name.") and its own blockers wait until it has
 * a name, since they would read " has no equation yet."; two or more items written under the same
 * name are said once per name, in the spelling of the first of them in model order (stocks, flows,
 * parameters). The engine refuses both, with text a student can't use.
 */
export function runBlockers(m: SbModel): string[] {
  const out: string[] = [];
  if (m.stocks.length === 0) out.push('Add at least one stock.');
  const nodes = [...m.stocks, ...m.flows, ...m.parameters];
  const names = nameIssues(m);
  if (names.some((n) => n.kind === 'empty')) out.push('An item has no name.');
  for (const n of names) {
    if (n.kind !== 'duplicate') continue;
    const first = nodes.find((node) => normaliseName(node.name) === n.name);
    out.push(`Two items are both called ${(first?.name ?? n.name).trim()}.`);
  }
  const named = (n: { name: string }) => normaliseName(n.name) !== '';
  const none = (name: string) => `${name} has no equation yet.`;
  for (const s of m.stocks.filter(named)) if (s.initial.trim() === '') out.push(none(s.name));
  for (const f of m.flows.filter(named)) {
    if (f.equation.trim() === '') out.push(none(f.name));
    if (f.from.kind !== 'stock' && f.to.kind !== 'stock') out.push(`${f.name} doesn't fill or drain any stock.`);
  }
  for (const p of m.parameters.filter(named)) {
    const eq = p.equation.trim();
    if (eq === '') out.push(none(p.name));
    else if (p.kind === 'fixed' && !isNumberText(eq)) {
      out.push(`${p.name} is a fixed parameter but isn't a number.`);
    }
  }
  if (!(m.sim.dt > 0)) out.push('The time step must be more than zero.');
  if (!(m.sim.stop > m.sim.start)) out.push('Stop must be after start.');
  if (m.sim.timeUnits.trim() === '') out.push('Give the time a unit (e.g. Year).');
  return out;
}
