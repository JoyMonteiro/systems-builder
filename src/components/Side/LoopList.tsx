import { describeLoop, findLoops } from '../../core/loops';
import type { SbModel } from '../../core/model';

interface Props {
  model: SbModel;
  activeLoopId: string | null;
  onSelect(id: string | null): void;
}

export function LoopList({ model, activeLoopId, onSelect }: Props) {
  const loops = findLoops(model);
  return (
    <section>
      <div className="mb-1 flex items-center justify-between">
        <h2 className="text-sm font-semibold">Loops</h2>
        {activeLoopId && (
          <button type="button" className="text-xs underline" onClick={() => onSelect(null)}>
            show all
          </button>
        )}
      </div>
      {loops.length === 0 ? (
        <p className="text-sm text-slate-500">No loops yet.</p>
      ) : (
        <ul className="space-y-1">
          {loops.map((l, i) => (
            <li key={`${l.id}-${l.type}-${i}`}>
              <button
                type="button"
                aria-pressed={l.id === activeLoopId}
                className={`w-full rounded px-2 py-1 text-left text-sm ${
                  l.id === activeLoopId ? 'bg-sky-100 font-medium' : 'hover:bg-slate-100'
                }`}
                onClick={() => onSelect(l.id === activeLoopId ? null : l.id)}
              >
                {describeLoop(model, l)}
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
