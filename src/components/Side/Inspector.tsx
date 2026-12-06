import type { Flow, Parameter, Polarity, SbModel, Stock } from '../../core/model';
import { nodeById } from '../../core/model';
import { formatUnits } from '../../core/units';
import { IssueNote } from './IssueNote';
import { hasEmptyEquation, issuesFor } from './issueMessages';

interface Props {
  model: SbModel;
  selectedId: string | null;
  onUpdate(id: string, patch: Partial<Stock & Flow & Parameter>): void;
  onLinkPolarity(id: string, p: Polarity): void;
}

const input = 'w-full rounded border border-slate-300 px-2 py-1 text-sm';

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block text-sm">
      <span className="mb-0.5 block text-slate-600">{label}</span>
      {children}
    </label>
  );
}

export function Inspector({ model, selectedId, onUpdate, onLinkPolarity }: Props) {
  if (!selectedId) return <p className="text-sm text-slate-500">Select an item on the canvas to edit it.</p>;

  const link = model.links.find((l) => l.id === selectedId);
  if (link) {
    const name = (id: string) => nodeById(model, id)?.name ?? id;
    return (
      <section className="space-y-2">
        <h2 className="text-sm font-semibold">Link</h2>
        <p className="text-sm">
          {name(link.fromId)} → {name(link.toId)}
        </p>
        <Field label="Polarity">
          <select
            className={input}
            value={link.polarity}
            onChange={(e) => onLinkPolarity(link.id, e.target.value as Polarity)}
          >
            <option value="same">same</option>
            <option value="opposite">opposite</option>
            <option value="unset">unset</option>
          </select>
        </Field>
      </section>
    );
  }

  const stock = model.stocks.find((x) => x.id === selectedId);
  const flow = model.flows.find((x) => x.id === selectedId);
  const param = model.parameters.find((x) => x.id === selectedId);
  const node = stock ?? flow ?? param;
  if (!node) return <p className="text-sm text-slate-500">Select an item on the canvas to edit it.</p>;

  const id = node.id;
  const issues = issuesFor(model, id);
  const emptyEq = hasEmptyEquation(model, id);
  const kindLabel = stock ? 'Stock' : flow ? 'Flow' : 'Parameter';

  return (
    <section className="space-y-2">
      <h2 className="text-sm font-semibold">{kindLabel}</h2>
      <Field label="Name">
        <input className={input} value={node.name} onChange={(e) => onUpdate(id, { name: e.target.value })} />
      </Field>
      <Field label="Units">
        <div className="flex items-center gap-2">
          <input className={input} value={node.units} onChange={(e) => onUpdate(id, { units: e.target.value })} />
          <span className="shrink-0 text-sm text-slate-600">{formatUnits(node.units)}</span>
        </div>
      </Field>
      {stock && (
        <Field label="Start value">
          <input className={input} value={stock.initial} onChange={(e) => onUpdate(id, { initial: e.target.value })} />
        </Field>
      )}
      {flow && (
        <Field label="Rate equation">
          <textarea
            className={input}
            rows={3}
            value={flow.equation}
            onChange={(e) => onUpdate(id, { equation: e.target.value })}
          />
        </Field>
      )}
      {param && (
        <>
          <fieldset className="text-sm">
            <legend className="mb-0.5 text-slate-600">Kind</legend>
            {(['fixed', 'relationship'] as const).map((k) => (
              <label key={k} className="mr-3">
                <input
                  type="radio"
                  name="param-kind"
                  checked={param.kind === k}
                  onChange={() => onUpdate(id, { kind: k })}
                />{' '}
                {k}
              </label>
            ))}
          </fieldset>
          <Field label={param.kind === 'fixed' ? 'Value' : 'Equation'}>
            {param.kind === 'fixed' ? (
              <input className={input} value={param.equation} onChange={(e) => onUpdate(id, { equation: e.target.value })} />
            ) : (
              <textarea
                className={input}
                rows={3}
                value={param.equation}
                onChange={(e) => onUpdate(id, { equation: e.target.value })}
              />
            )}
          </Field>
        </>
      )}
      {emptyEq && <p className="text-sm text-slate-400">no equation yet</p>}
      {issues.map((t, i) => (
        // Keyed by item and message, so a note opened for one item starts closed for the next.
        <IssueNote key={`${id}:${i}:${t}`} text={t} />
      ))}
    </section>
  );
}
