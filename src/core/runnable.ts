import type { SbModel } from './model';
import { DECIMAL } from './references';

/** Why the model can't run yet, in a fixed order: stocks, then items in model order, then sim specs. Empty when runnable. */
export function runBlockers(m: SbModel): string[] {
  const out: string[] = [];
  if (m.stocks.length === 0) out.push('Add at least one stock.');
  const none = (name: string) => `${name} has no equation yet.`;
  for (const s of m.stocks) if (s.initial.trim() === '') out.push(none(s.name));
  for (const f of m.flows) {
    if (f.equation.trim() === '') out.push(none(f.name));
    if (f.from.kind !== 'stock' && f.to.kind !== 'stock') out.push(`${f.name} doesn't fill or drain any stock.`);
  }
  for (const p of m.parameters) {
    const eq = p.equation.trim();
    if (eq === '') out.push(none(p.name));
    else if (p.kind === 'fixed' && (!DECIMAL.test(eq) || !Number.isFinite(Number(eq)))) {
      out.push(`${p.name} is a fixed parameter but isn't a number.`);
    }
  }
  if (!(m.sim.dt > 0)) out.push('The time step must be more than zero.');
  if (!(m.sim.stop > m.sim.start)) out.push('Stop must be after start.');
  return out;
}
