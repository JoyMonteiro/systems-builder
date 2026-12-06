import type { RunResult } from '../../core/engine';
import type { SbModel } from '../../core/model';
import { normaliseName } from '../../core/names';

/** Each stock's last value in a run, to 4 significant figures; NaN or ±Infinity reads "not a number". */
export function finalValues(result: RunResult, m: SbModel): { name: string; value: string; units: string }[] {
  return m.stocks.map((s) => {
    const series = result.series[normaliseName(s.name)] ?? [];
    const last = series[series.length - 1];
    const value = last === undefined ? '' : Number.isFinite(last) ? last.toPrecision(4) : 'not a number';
    return { name: s.name, value, units: s.units };
  });
}
