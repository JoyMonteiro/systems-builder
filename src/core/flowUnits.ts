import type { Flow, SbModel, Stock } from './model';
import { formatUnits } from './units';

/**
 * What a flow's units must be, from the stocks it drains and fills and the model's time units, for the
 * flow's inspector: "Drains S1 and fills S2, so it should come out in J per Year." Stock names and units
 * are shown as written (units in display form).
 */
export function flowUnitsHint(m: SbModel, flow: Flow): string {
  const stockAt = (end: Flow['from']): Stock | undefined =>
    end.kind === 'stock' ? m.stocks.find((s) => s.id === end.stockId) : undefined;
  const drains = stockAt(flow.from);
  const fills = stockAt(flow.to);
  const parts = [drains && `drains ${drains.name}`, fills && `fills ${fills.name}`].filter(Boolean) as string[];
  if (parts.length === 0) return '';
  const what = parts.join(' and ');
  const lead = what[0].toUpperCase() + what.slice(1);
  const time = m.sim.timeUnits.trim();
  const units = [...new Set([drains, fills].filter((s): s is Stock => !!s).map((s) => s.units.trim()))];
  if (units.length > 1) return `${lead}, but those stocks have different units, so no flow units can match both.`;
  const stockUnits = units[0] ?? '';
  if (stockUnits === '' && time === '') return `${lead}, so it should come out in the stock's units per time unit.`;
  if (stockUnits === '') return `${lead}, so it should come out in the stock's units per ${formatUnits(time)}.`;
  if (time === '') return `${lead}, so it should come out in ${formatUnits(stockUnits)} per time unit.`;
  return `${lead}, so it should come out in ${formatUnits(stockUnits)} per ${formatUnits(time)}.`;
}
