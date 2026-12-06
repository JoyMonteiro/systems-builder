import { useRef, useState } from 'react';
import type { SbModel } from '../../core/model';
import type { ImportResult } from '../../core/xmile';
import { xmileExportError } from '../../utils/exportFiles';

export interface ModelBarProps {
  models: SbModel[];
  currentId: string | null;
  onSelect(id: string): void;
  onNew(): void;
  onRename(id: string, title: string): void;
  onDelete(id: string): void;
  onExportXmile(): void;
  onExportPng(): Promise<void>;
  /** True while the diagram isn't shown (the help page is open). */
  exportPngDisabled?: boolean;
  onImport(xml: string): ImportResult;
}

export const IMPORT_NOT_OURS = "This file wasn't made with systems-builder.";
export const IMPORT_UNREADABLE = "This file couldn't be read.";

const btn = 'rounded border px-2 py-1 text-sm hover:bg-slate-100 disabled:opacity-50';

export function ModelBar(props: ModelBarProps) {
  const { models, currentId } = props;
  const model = models.find((m) => m.id === currentId) ?? null;
  const [renaming, setRenaming] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  // Set by Esc so a blur fired while the field unmounts doesn't commit.
  const cancelled = useRef(false);

  // Any successful action clears an earlier import error.
  const ok = (fn: () => void) => () => {
    setError(null);
    fn();
  };

  const commitRename = () => {
    if (!cancelled.current && model && renaming !== null && renaming.trim() !== '')
      props.onRename(model.id, renaming.trim());
    setRenaming(null);
  };

  const onFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const input = e.currentTarget;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    let text: string;
    try {
      text = await file.text();
    } catch {
      setError(IMPORT_UNREADABLE);
      return;
    }
    const res = props.onImport(text);
    if (res.ok) setError(null);
    else setError(res.reason === 'not-ours' ? IMPORT_NOT_OURS : IMPORT_UNREADABLE);
  };

  return (
    <div className="flex flex-wrap items-center gap-2 text-sm font-normal">
      {renaming !== null && model ? (
        <input
          aria-label="Model title"
          className="rounded border px-2 py-1"
          autoFocus
          value={renaming}
          onChange={(e) => setRenaming(e.target.value)}
          onBlur={commitRename}
          onKeyDown={(e) => {
            if (e.key === 'Enter') commitRename();
            if (e.key === 'Escape') {
              cancelled.current = true;
              setRenaming(null);
            }
          }}
        />
      ) : (
        <select
          aria-label="Model"
          className="rounded border px-2 py-1"
          value={currentId ?? ''}
          onChange={(e) => {
            setConfirming(false);
            setError(null);
            props.onSelect(e.target.value);
          }}
        >
          {models.map((m) => (
            <option key={m.id} value={m.id}>
              {m.title}
            </option>
          ))}
        </select>
      )}
      <button
        className={btn}
        onClick={ok(() => {
          setConfirming(false);
          props.onNew();
        })}
      >
        New
      </button>
      <button
        className={btn}
        disabled={!model}
        onClick={() => {
          cancelled.current = false;
          if (model) setRenaming(model.title);
        }}
      >
        Rename
      </button>
      {confirming && model ? (
        <span className="flex items-center gap-1">
          Delete '{model.title}'?
          <button
            className={`${btn} border-red-400 text-red-700`}
            onClick={ok(() => {
              setConfirming(false);
              props.onDelete(model.id);
            })}
          >
            Yes
          </button>
          <button className={btn} onClick={() => setConfirming(false)}>
            No
          </button>
        </span>
      ) : (
        <button className={btn} disabled={!model} onClick={() => setConfirming(true)}>
          Delete
        </button>
      )}
      <span className="mx-1 h-5 border-l" />
      <button
        className={btn}
        disabled={!model}
        onClick={() => {
          const refused = model && xmileExportError(model);
          if (refused) setError(refused);
          else ok(props.onExportXmile)();
        }}
      >
        Export XMILE
      </button>
      <button
        className={btn}
        disabled={!model || busy || props.exportPngDisabled}
        onClick={() => {
          setError(null);
          setBusy(true);
          props
            .onExportPng()
            .catch((err: unknown) => {
              console.error('PNG export failed', err);
              setError("The picture couldn't be made.");
            })
            .finally(() => setBusy(false));
        }}
      >
        Export PNG
      </button>
      <button className={btn} onClick={() => fileRef.current?.click()}>
        Import
      </button>
      <input ref={fileRef} type="file" accept=".xmile,.xml" className="hidden" onChange={(e) => void onFile(e)} />
      {error && (
        <span role="alert" className="flex items-center gap-1 rounded bg-red-50 px-2 py-1 text-red-800">
          {error}
          <button aria-label="Dismiss" className="px-1" onClick={() => setError(null)}>
            ×
          </button>
        </span>
      )}
    </div>
  );
}
