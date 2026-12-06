import { useEffect, useRef } from 'react';
import uPlot from 'uplot';
import 'uplot/dist/uPlot.min.css';
import type { RunResult } from '../../core/engine';
import type { SbModel } from '../../core/model';
import { normaliseName } from '../../core/names';
import { formatUnits } from '../../core/units';
import { COLOURS } from './colours';


/** #rrggbb at the given opacity. */
const faint = (hex: string, alpha: number) => {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
};

/** uPlot draws nulls as gaps; NaN or ±Infinity would break its scales. */
const finite = (v: number[]) => v.map((x) => (Number.isFinite(x) ? x : null));

interface Props {
  model: SbModel;
  result: RunResult;
  previous: RunResult | null;
  hidden: Set<string>; // stock ids switched off
}

/** Every stock of the run against time, one y-axis per distinct units text; the previous run faint and dashed. */
export function RunChart({ model, result, previous, hidden }: Props) {
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const stocks = model.stocks
      .map((s, i) => ({ s, key: normaliseName(s.name), colour: COLOURS[i % COLOURS.length] }))
      .filter((x) => result.series[x.key]);
    const unitKeys = [...new Set(stocks.map((x) => x.s.units.trim()))];
    const scaleOf = (u: string) => `u${unitKeys.indexOf(u.trim())}`;

    // The previous run may have a different time step: join both on one time axis, gaps as nulls.
    const now: uPlot.AlignedData = [result.time, ...stocks.map((x) => finite(result.series[x.key]))];
    const prevStocks = previous ? stocks.filter((x) => previous.series[x.key]) : [];
    const data =
      previous && prevStocks.length > 0
        ? uPlot.join([now, [previous.time, ...prevStocks.map((x) => finite(previous.series[x.key]))]])
        : now;

    const series: uPlot.Series[] = [
      { label: model.sim.timeUnits || 'time' },
      ...stocks.map((x) => ({
        label: x.s.name,
        scale: scaleOf(x.s.units),
        stroke: x.colour,
        width: 2,
        spanGaps: true,
        show: !hidden.has(x.s.id),
      })),
      ...prevStocks.map((x) => ({
        label: `${x.s.name} (previous run)`,
        scale: scaleOf(x.s.units),
        stroke: faint(x.colour, 0.3),
        dash: [6, 4],
        width: 2,
        spanGaps: true,
        show: !hidden.has(x.s.id),
      })),
    ];
    const axes: uPlot.Axis[] = [
      { label: model.sim.timeUnits },
      ...unitKeys.map((u, i) => ({
        scale: `u${i}`,
        label: formatUnits(u) || '(no units)',
        side: i % 2 === 0 ? 3 : 1, // alternate left, right
        grid: { show: i === 0 },
      })),
    ];
    const scales: uPlot.Scales = { x: { time: false } };
    unitKeys.forEach((_u, i) => (scales[`u${i}`] = {}));

    const size = () => ({ width: Math.max(200, el.clientWidth), height: Math.max(150, el.clientHeight) });
    const plot = new uPlot({ ...size(), series, axes, scales, legend: { show: false } }, data, el);
    const ro = new ResizeObserver(() => plot.setSize(size()));
    ro.observe(el);
    return () => {
      ro.disconnect();
      plot.destroy();
    };
  }, [model, result, previous, hidden]);

  return <div ref={box} className="h-full min-h-[150px] w-full" />;
}
