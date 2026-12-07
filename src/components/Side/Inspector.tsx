import { flowUnitsHint } from '../../core/flowUnits';
import type { Flow, Parameter, Polarity, SbModel, SimSpec, Stock } from '../../core/model';
import { linkHasSign, nodeById } from '../../core/model';
import { formatUnits } from '../../core/units';
import { ModelSettings } from './ModelSettings';
import { IssueNote } from './IssueNote';
import type { ItemCheck } from './itemChecks';

interface Props {
  model: SbModel;
  selectedId: string | null;
  /** What the selected item shows (from itemChecks); undefined when it has nothing. */
  check?: ItemCheck;
  onUpdate(id: string, patch: Partial<Stock & Flow & Parameter>): void;
  onLinkPolarity(id: string, p: Polarity): void;
  onAddLink(fromId: string, toId: string): void;
  onSim(patch: Partial<SimSpec>): void;
  /** Show the model's time units (clears the selection and focuses the field). */
  onShowModel(): void;
  focusTimeUnits: number;
  onRename(title: string): void;
  onDelete(): void;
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

export function Inspector(props: Props) {
  const { model, selectedId, check, onUpdate, onLinkPolarity, onAddLink, onSim, onShowModel, focusTimeUnits } = props;
  const settings = (
    <ModelSettings
      model={model}
      onSim={onSim}
      focusTimeUnits={focusTimeUnits}
      onRename={props.onRename}
      onDelete={props.onDelete}
    />
  );
  if (!selectedId) return settings;

  const link = model.links.find((l) => l.id === selectedId);
  if (link) {
    const name = (id: string) => nodeById(model, id)?.name ?? id;
    return (
      <section className="space-y-2">
        <h2 className="text-sm font-semibold">Link</h2>
        <p className="text-sm">
          {name(link.fromId)} → {name(link.toId)}
        </p>
        {linkHasSign(model, link) && (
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
        )}
      </section>
    );
  }

  const stock = model.stocks.find((x) => x.id === selectedId);
  const flow = model.flows.find((x) => x.id === selectedId);
  const param = model.parameters.find((x) => x.id === selectedId);
  const node = stock ?? flow ?? param;
  if (!node) return settings;

  const id = node.id;
  const notes = check?.notes ?? [];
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
        {flow && (
          <span className="mt-0.5 block text-xs text-slate-500">
            {flowUnitsHint(model, flow)}{' '}
            <button type="button" className="text-blue-700 underline" onClick={onShowModel}>
              Time units: {model.sim.timeUnits.trim() || 'none'}. Change
            </button>
          </span>
        )}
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
      {check?.noEquation && (
        <p className="text-sm text-slate-400">{stock ? 'no start value yet' : 'no equation yet'}</p>
      )}
      {notes.map((n, i) => (
        // Keyed by item and message, so a note opened for one item (or for an earlier "came to") starts closed.
        <IssueNote
          key={`${id}:${i}:${n.text}:${n.detail ?? ''}`}
          text={n.text}
          detail={n.detail}
          action={
            n.addLinkFrom !== undefined
              ? { label: 'Add the link', onClick: () => onAddLink(n.addLinkFrom!, id) }
              : n.showTimeUnits
                ? { label: 'Change time units', onClick: onShowModel }
                : undefined
          }
        />
      ))}
    </section>
  );
}
