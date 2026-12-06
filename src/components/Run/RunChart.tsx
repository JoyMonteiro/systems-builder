import { useEffect, useRef } from 'react';
import uPlot from 'uplot';
import 'uplot/dist/uPlot.min.css';
import { chartSpec, type RunSnapshot } from './chartSpec';

/** #rrggbb at the given opacity. */
const faint = (hex: string, alpha: number) => {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
};

/** uPlot draws nulls as gaps; NaN or ±Infinity would break its scales. */
const finite = (v: number[]) => v.map((x) => (Number.isFinite(x) ? x : null));

interface Props {
  run: RunSnapshot;
  previous: RunSnapshot | null;
  hidden: Set<string>; // stock ids switched off
}

/** Every stock of the run against time, drawn with the model it ran; the previous run faint and dashed. */
export function RunChart({ run, previous, hidden }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const plotRef = useRef<{ plot: uPlot; ids: string[] } | null>(null);
  const hiddenRef = useRef(hidden);
  hiddenRef.current = hidden;

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const spec = chartSpec(run);
    const result = run.result;
    const now: uPlot.AlignedData = [result.time, ...spec.lines.map((l) => finite(result.series[l.key]))];
    // The previous run has the same stocks (else it was cleared) but may have another time step: join on one time axis.
    const prev = previous ? spec.lines.filter((l) => previous.result.series[l.key]) : [];
    const data =
      previous && prev.length > 0
        ? uPlot.join([now, [previous.result.time, ...prev.map((l) => finite(previous.result.series[l.key]))]])
        : now;
    const show = (id: string) => !hiddenRef.current.has(id);
    const series: uPlot.Series[] = [
      { label: spec.timeLabel || 'time' },
      ...spec.lines.map((l) => ({ label: l.label, scale: l.scale, stroke: l.colour, width: 2, spanGaps: true, show: show(l.id) })),
      ...prev.map((l) => ({
        label: `${l.label} (previous run)`,
        scale: l.scale,
        stroke: faint(l.colour, 0.3),
        dash: [6, 4],
        width: 2,
        spanGaps: true,
        show: show(l.id),
      })),
    ];
    const axes: uPlot.Axis[] = [
      { label: spec.timeLabel },
      ...spec.axes.map((a, i) => ({ scale: a.scale, label: a.label, side: a.side, grid: { show: i === 0 } })),
    ];
    const scales: uPlot.Scales = { x: { time: false } };
    for (const a of spec.axes) scales[a.scale] = {};

    const size = () => ({ width: Math.max(200, el.clientWidth), height: Math.max(150, el.clientHeight) });
    const plot = new uPlot({ ...size(), series, axes, scales, legend: { show: false } }, data, el);
    plotRef.current = { plot, ids: [...spec.lines.map((l) => l.id), ...prev.map((l) => l.id)] };
    const ro = new ResizeObserver(() => plot.setSize(size()));
    ro.observe(el);
    return () => {
      ro.disconnect();
      plot.destroy();
      plotRef.current = null;
    };
  }, [run, previous]);

  // Toggling a stock shows or hides its lines without rebuilding the chart.
  useEffect(() => {
    const p = plotRef.current;
    if (!p) return;
    p.ids.forEach((id, i) => {
      const want = !hidden.has(id);
      if (p.plot.series[i + 1].show !== want) p.plot.setSeries(i + 1, { show: want });
    });
  }, [hidden]);

  return <div ref={box} className="h-full min-h-[150px] w-full" />;
}
