import type { RunResult } from '../../core/engine';
import type { SbModel } from '../../core/model';
import { normaliseName } from '../../core/names';
import { formatUnits } from '../../core/units';
import { COLOURS } from './colours';

/** A run and the exact model it ran: everything drawn for the run comes from this model, not the live one. */
export interface RunSnapshot { result: RunResult; model: SbModel }

export interface ChartLine { id: string; label: string; key: string; scale: string; colour: string }
export interface ChartAxis { scale: string; label: string; side: 1 | 3 }

/** Lines and y-axes for a run: one axis per distinct (trimmed) units text, alternating left and right. */
export function chartSpec(snap: RunSnapshot): { timeLabel: string; lines: ChartLine[]; axes: ChartAxis[] } {
  const stocks = snap.model.stocks
    .map((s, i) => ({ s, key: normaliseName(s.name), colour: COLOURS[i % COLOURS.length] }))
    .filter((x) => snap.result.series[x.key]);
  const unitKeys = [...new Set(stocks.map((x) => x.s.units.trim()))];
  return {
    timeLabel: snap.model.sim.timeUnits,
    lines: stocks.map((x) => ({
      id: x.s.id,
      label: x.s.name,
      key: x.key,
      scale: `u${unitKeys.indexOf(x.s.units.trim())}`,
      colour: x.colour,
    })),
    axes: unitKeys.map((u, i) => ({ scale: `u${i}`, label: formatUnits(u) || '(no units)', side: i % 2 === 0 ? 3 : 1 })),
  };
}

/** Stock ids and names of a model: a change means a previous run's lines would be mislabelled. */
export const stockSignature = (m: SbModel) => m.stocks.map((s) => `${s.id}:${normaliseName(s.name)}`).join('|');
