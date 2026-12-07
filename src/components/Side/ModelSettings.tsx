import { useEffect, useRef, useState } from 'react';
import type { SbModel, SimSpec } from '../../core/model';
import { unitsPerTime } from '../../core/units';
import { NumberField } from '../common/NumberField';

interface Props {
  model: SbModel;
  onSim(patch: Partial<SimSpec>): void;
  /** Goes up each time something asks to show the time units: the field is focused and flashed. */
  focusTimeUnits: number;
}

const input = 'w-full rounded border px-2 py-1 text-sm';

/** The model's own settings, shown in the inspector when nothing is selected. */
export function ModelSettings({ model, onSim, focusTimeUnits }: Props) {
  const ref = useRef<HTMLInputElement>(null);
  const [flash, setFlash] = useState(false);
  useEffect(() => {
    if (focusTimeUnits === 0) return;
    ref.current?.focus();
    ref.current?.select();
    setFlash(true);
    const t = setTimeout(() => setFlash(false), 1500);
    return () => clearTimeout(t);
  }, [focusTimeUnits]);

  return (
    <section className="space-y-2" aria-label="Model settings">
      <p className="text-sm text-slate-500">Select an item on the canvas to edit it.</p>
      <h2 className="text-sm font-semibold">Model</h2>
      <label className="block text-sm">
        <span className="mb-0.5 block text-slate-600">Time units</span>
        <input
          ref={ref}
          className={`${input} transition-shadow ${flash ? 'ring-2 ring-amber-400' : ''}`}
          value={model.sim.timeUnits}
          placeholder="e.g. Year, Day, s"
          onChange={(e) => onSim({ timeUnits: e.target.value })}
        />
        <span className="mt-0.5 block text-xs text-slate-500">
          Flows into or out of a stock are measured per this unit: a stock in J needs flows in{' '}
          {model.sim.timeUnits.trim() ? unitsPerTime('J', model.sim.timeUnits.trim()) : 'J per time unit'}.
        </span>
      </label>
      <div className="space-y-1 text-sm">
        <NumberField label="Start" value={model.sim.start} onChange={(v) => onSim({ start: v })} />
        <NumberField label="Stop" value={model.sim.stop} onChange={(v) => onSim({ stop: v })} />
        <NumberField label="Time step" value={model.sim.dt} onChange={(v) => onSim({ dt: v })} />
        <p className="text-xs text-slate-500">Start, stop and time step are in the time units.</p>
      </div>
    </section>
  );
}
