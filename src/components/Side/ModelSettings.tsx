import { useEffect, useRef, useState } from 'react';
import type { SbModel, SimSpec } from '../../core/model';
import { unitsPerTime } from '../../core/units';
import { NumberField } from '../common/NumberField';

interface Props {
  model: SbModel;
  onSim(patch: Partial<SimSpec>): void;
  /** Goes up each time something asks to show the time units: the field is focused and flashed. */
  focusTimeUnits: number;
  onRename(title: string): void;
  onDelete(): void;
}

const input = 'w-full rounded border px-2 py-1 text-sm';
const btn = 'rounded border px-2 py-0.5 text-xs hover:bg-slate-100';

/** The model's title, with rename and delete. */
function ModelTitle({ title, onRename, onDelete }: { title: string; onRename(t: string): void; onDelete(): void }) {
  const [renaming, setRenaming] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  // Set by Esc so a blur fired while the field unmounts doesn't commit.
  const cancelled = useRef(false);
  const commit = () => {
    if (!cancelled.current && renaming !== null && renaming.trim() !== '') onRename(renaming.trim());
    setRenaming(null);
  };

  if (renaming !== null)
    return (
      <input
        aria-label="Model title"
        className={input}
        autoFocus
        value={renaming}
        onChange={(e) => setRenaming(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === 'Enter') commit();
          if (e.key === 'Escape') {
            cancelled.current = true;
            setRenaming(null);
          }
        }}
      />
    );

  return (
    <div className="space-y-1">
      <h2 className="break-words text-base font-semibold">{title}</h2>
      {confirming ? (
        <div className="flex flex-wrap items-center gap-1 text-sm">
          Delete this model?
          <button
            className={`${btn} border-red-400 text-red-700`}
            onClick={() => {
              setConfirming(false);
              onDelete();
            }}
          >
            Yes
          </button>
          <button className={btn} onClick={() => setConfirming(false)}>
            No
          </button>
        </div>
      ) : (
        <div className="flex gap-1">
          <button
            className={btn}
            onClick={() => {
              cancelled.current = false;
              setRenaming(title);
            }}
          >
            Rename
          </button>
          <button className={btn} onClick={() => setConfirming(true)}>
            Delete
          </button>
        </div>
      )}
    </div>
  );
}

/** The model's own settings, shown in the inspector when nothing is selected. */
export function ModelSettings({ model, onSim, focusTimeUnits, onRename, onDelete }: Props) {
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
      <ModelTitle key={model.id} title={model.title} onRename={onRename} onDelete={onDelete} />
      <p className="text-sm text-slate-500">Select an item on the canvas to edit it.</p>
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
