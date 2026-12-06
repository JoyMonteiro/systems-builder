import { useEffect, useMemo, useRef, useState } from 'react';
import type { ModelEngine } from '../../core/engine';
import { type SbModel, type SimSpec, sameIgnoringLayout } from '../../core/model';
import { runBlockers } from '../../core/runnable';
import { formatUnits } from '../../core/units';
import { useModelStore } from '../../store/modelStore';
import { type RunSnapshot, stockSignature } from './chartSpec';
import { COLOURS } from './colours';
import { RunChart } from './RunChart';
import { finalValues } from './finalValues';
import { runFailure } from './runFailure';

/** A number field that writes to the store only when its text is a finite number, so "", "-" or "0." mid-edit never writes NaN. */
function NumberField({ label, value, onChange }: { label: string; value: number; onChange: (v: number) => void }) {
  const [text, setText] = useState(String(value));
  const [seen, setSeen] = useState(value);
  if (value !== seen) {
    // Changed outside this field (undo, import): show it.
    setSeen(value);
    if (Number(text) !== value) setText(String(value));
  }
  return (
    <label className="flex items-center gap-1">
      {label}
      <input
        className="w-20 rounded border px-1"
        inputMode="decimal"
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          const t = e.target.value.trim();
          const v = Number(t);
          if (t !== '' && Number.isFinite(v)) {
            setSeen(v);
            onChange(v);
          }
        }}
        onBlur={() => setText(String(value))}
      />
    </label>
  );
}

interface Props {
  model: SbModel;
  engine: ModelEngine | null;
  engineFailed: boolean;
}

/** Sim specs, the Run button, the chart and the final values. Mount with key={model.id}: runs belong to one model. */
export function RunPanel({ model, engine, engineFailed }: Props) {
  const setSim = useModelStore((s) => s.setSim);
  const sim = (patch: Partial<SimSpec>) => setSim(patch);
  const blockers = useMemo(() => runBlockers(model), [model]);
  const [run, setRun] = useState<RunSnapshot | null>(null);
  const [previous, setPrevious] = useState<RunSnapshot | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [running, setRunning] = useState(false);
  const [hidden, setHidden] = useState<Set<string>>(new Set());
  const live = useRef(true);
  useEffect(() => {
    live.current = true;
    return () => {
      live.current = false;
    };
  }, []);

  // A stock renamed, added or removed: the previous run's lines would be mislabelled, so drop it.
  const sig = stockSignature(model);
  if (previous && sig !== stockSignature(previous.model)) setPrevious(null);

  const startRun = async () => {
    if (!engine) return;
    const m = model; // the exact model run; the run is drawn with it, never with later edits
    setRunning(true);
    setError(null);
    try {
      const result = await engine.run(m);
      if (!live.current) return;
      setPrevious(run && stockSignature(run.model) === stockSignature(m) ? run : null);
      setRun({ result, model: m });
    } catch (e) {
      // Plain copy for the student; the engine's text goes to the console.
      const text = runFailure(e);
      if (live.current) setError(text);
    } finally {
      if (live.current) setRunning(false);
    }
  };

  const disabledReason = engineFailed
    ? "Running isn't available right now."
    : !engine
      ? 'Getting ready to run…'
      : null;
  const canRun = disabledReason === null && blockers.length === 0 && !running;
  // Dragging items around doesn't change what a run would give.
  const stale = useMemo(() => run !== null && !sameIgnoringLayout(run.model, model), [run, model]);

  return (
    <div className="flex h-full flex-col gap-2 p-2 text-sm">
      <div className="flex flex-wrap items-center gap-3">
        <NumberField label="Start" value={model.sim.start} onChange={(v) => sim({ start: v })} />
        <NumberField label="Stop" value={model.sim.stop} onChange={(v) => sim({ stop: v })} />
        <NumberField label="Time step" value={model.sim.dt} onChange={(v) => sim({ dt: v })} />
        <label className="flex items-center gap-1">
          Time units
          <input
            className="w-24 rounded border px-1"
            value={model.sim.timeUnits}
            onChange={(e) => sim({ timeUnits: e.target.value })}
          />
        </label>
        <button
          className="rounded bg-blue-600 px-3 py-1 text-white disabled:bg-slate-300"
          disabled={!canRun}
          onClick={startRun}
        >
          {running ? 'Running…' : 'Run'}
        </button>
        {disabledReason && <span className="text-xs text-slate-500">{disabledReason}</span>}
      </div>
      {blockers.length > 0 && (
        <ul className="list-disc pl-5 text-xs text-slate-600">
          {blockers.map((b) => (
            <li key={b}>{b}</li>
          ))}
        </ul>
      )}
      {error && (
        <p role="alert" className="text-xs text-red-700">
          {error}
        </p>
      )}
      {stale && <p className="text-xs text-slate-500">The model has changed since this run.</p>}
      {run && (
        <div className="flex min-h-0 flex-1 gap-3">
          <div className="min-w-0 flex-1">
            <RunChart run={run} previous={previous} hidden={hidden} />
          </div>
          <div className="w-56 shrink-0 space-y-2 overflow-y-auto">
            <div className="space-y-1">
              {run.model.stocks.map((s, i) => (
                <label key={s.id} className="flex items-center gap-1">
                  <input
                    type="checkbox"
                    checked={!hidden.has(s.id)}
                    onChange={() => {
                      const next = new Set(hidden);
                      if (next.has(s.id)) next.delete(s.id);
                      else next.add(s.id);
                      setHidden(next);
                    }}
                  />
                  <span style={{ color: COLOURS[i % COLOURS.length] }}>■</span> {s.name}
                </label>
              ))}
              {previous && <p className="text-xs text-slate-500">Faint dashed lines: the previous run.</p>}
            </div>
            <table className="w-full text-xs">
              <caption className="text-left font-semibold">Final values</caption>
              <tbody>
                {finalValues(run.result, run.model).map((r) => (
                  <tr key={r.name}>
                    <td className="pr-2">{r.name}</td>
                    <td className="pr-2 text-right">{r.value}</td>
                    <td>{formatUnits(r.units)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
