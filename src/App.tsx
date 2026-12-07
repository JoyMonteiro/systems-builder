import { useEffect, useMemo, useState } from 'react';
import { Canvas, DIAGRAM_ID } from './components/Canvas/Canvas';
import { HelpPage } from './components/Help/HelpPage';
import { ModelBar } from './components/Models/ModelBar';
import { Inspector } from './components/Side/Inspector';
import { flaggedIds, type ItemCheck, itemChecks } from './components/Side/itemChecks';
import { RunPanel } from './components/Run/RunPanel';
import { LoopList } from './components/Side/LoopList';
import { useChecks } from './components/Side/useChecks';
import type { ModelEngine } from './core/engine';
import { findLoops } from './core/loops';
import { toXmile } from './core/xmile';
import { current, useModelStore } from './store/modelStore';
import { diagramPng, download, safeFilename } from './utils/exportFiles';

export default function App() {
  const hydrated = useModelStore((s) => s.hydrated);
  const currentId = useModelStore((s) => s.currentId);
  const storageFailed = useModelStore((s) => s.storageFailed);
  const saveFailed = useModelStore((s) => s.saveFailed);
  const otherTab = useModelStore((s) => s.otherTab);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [activeLoopId, setActiveLoopId] = useState<string | null>(null);
  const model = useModelStore(current);
  const update = useModelStore((s) => s.update);
  const setLinkPolarity = useModelStore((s) => s.setLinkPolarity);
  const addLink = useModelStore((s) => s.addLink);
  const setSim = useModelStore((s) => s.setSim);
  const [focusTimeUnits, setFocusTimeUnits] = useState(0);
  const showModel = () => {
    setSelectedId(null);
    setFocusTimeUnits((n) => n + 1);
  };
  const models = useModelStore((s) => s.models);
  const newModel = useModelStore((s) => s.newModel);
  const selectModel = useModelStore((s) => s.selectModel);
  const renameModel = useModelStore((s) => s.renameModel);
  const deleteModel = useModelStore((s) => s.deleteModel);
  const importModel = useModelStore((s) => s.importModel);

  // One engine for the app. Its module is loaded after the first render and its wasm only in the
  // engine's worker, on the first check; if either fails the editor keeps its own checks.
  const [engine, setEngine] = useState<ModelEngine | null>(null);
  const [engineFailed, setEngineFailed] = useState(false);
  useEffect(() => {
    let live = true;
    import('./core/engine').then(
      (mod) => {
        if (live) setEngine(mod.createSimlinEngine());
      },
      () => {
        if (live) setEngineFailed(true);
      },
    );
    return () => {
      live = false;
    };
  }, []);
  const checks = useChecks(engine, model);
  const byItem = useMemo(
    () => (model ? itemChecks(model, checks.result) : new Map<string, ItemCheck>()),
    [model, checks.result],
  );
  const flagged = useMemo(() => flaggedIds(byItem), [byItem]);
  const [marksHidden, setMarksHidden] = useState(false);
  const [showHelp, setShowHelp] = useState(false);

  const exportXmile = () => {
    if (!model) return;
    download(new Blob([toXmile(model)], { type: 'application/xml' }), `${safeFilename(model.title)}.xmile`);
  };
  const exportPng = async () => {
    const el = document.getElementById(DIAGRAM_ID);
    if (!model || !el || showHelp) return;
    // Draw without selection styling, loop isolation or amber marks: clear them and wait for the repaint.
    const [savedSelection, savedLoop] = [selectedId, activeLoopId];
    setSelectedId(null);
    setActiveLoopId(null);
    setMarksHidden(true);
    try {
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      download(await diagramPng(el), `${safeFilename(model.title)}.png`);
    } finally {
      setSelectedId(savedSelection);
      setActiveLoopId(savedLoop);
      setMarksHidden(false);
    }
  };

  // A selection belongs to one model: clear it when the current model changes.
  const [selectionModelId, setSelectionModelId] = useState(currentId);
  if (selectionModelId !== currentId) {
    setSelectionModelId(currentId);
    setSelectedId(null);
    setActiveLoopId(null);
  }
  // Clear the isolated loop once it no longer exists (a link removed, a polarity changed the id set).
  if (activeLoopId && model && !findLoops(model).some((l) => l.id === activeLoopId)) setActiveLoopId(null);

  // Once saved models are read (or reading failed), start with one model so the canvas has
  // something to draw. Reads live state, so a second run of the effect (StrictMode) adds none.
  useEffect(() => {
    if (!hydrated) return;
    const s = useModelStore.getState();
    if (s.models.length === 0) s.newModel('Untitled model');
    else if (!s.models.some((m) => m.id === s.currentId)) s.selectModel(s.models[0].id);
    // models.length: deleting the last model starts a fresh one.
  }, [hydrated, models.length]);

  return (
    <div className="flex h-screen flex-col">
      <header className="flex flex-wrap items-center gap-4 border-b px-4 py-2">
        <span className="font-semibold">systems-builder</span>
        {hydrated && (
          <ModelBar
            models={models}
            currentId={currentId}
            onSelect={selectModel}
            onNew={() => selectModel(newModel())}
            onExportXmile={exportXmile}
            onExportPng={exportPng}
            exportPngDisabled={showHelp}
            onImport={importModel}
          />
        )}
        <button
          type="button"
          className="ml-auto rounded border px-2 py-1 text-sm hover:bg-slate-100"
          aria-pressed={showHelp}
          onClick={() => {
            if (!showHelp) {
              setSelectedId(null);
              setActiveLoopId(null);
            }
            setShowHelp(!showHelp);
          }}
        >
          {showHelp ? 'Close help' : 'Help'}
        </button>
      </header>
      {storageFailed && (
        <div role="alert" className="border-b border-amber-300 bg-amber-50 px-4 py-2 text-sm text-amber-900">
          Your saved models couldn't be read, so nothing you do now will be saved. Export your work as XMILE before
          closing.
        </div>
      )}
      {saveFailed && (
        <div role="alert" className="border-b border-amber-300 bg-amber-50 px-4 py-2 text-sm text-amber-900">
          Your work couldn't be saved. Export your work as XMILE before closing.
        </div>
      )}
      {otherTab && (
        <div role="alert" className="border-b border-amber-300 bg-amber-50 px-4 py-2 text-sm text-amber-900">
          systems-builder is open in another tab. Changes here won't be saved — close this tab and use the other one.
        </div>
      )}
      {showHelp && (
        <main className="min-h-0 flex-1">
          <HelpPage onClose={() => setShowHelp(false)} />
        </main>
      )}
      <main className={showHelp ? 'hidden' : 'flex min-h-0 flex-1'}>
        <div className="flex min-w-0 flex-1 flex-col">
          <div className="min-h-0 flex-1">
            {hydrated && currentId ? (
              <Canvas
                key={currentId}
                selectedId={selectedId}
                onSelect={setSelectedId}
                activeLoopId={activeLoopId}
                flaggedIds={marksHidden ? undefined : flagged}
                inert={showHelp}
              />
            ) : (
              <div className="flex h-full items-center justify-center text-slate-500">Loading…</div>
            )}
          </div>
          {hydrated && model && (
            <section className="h-80 shrink-0 border-t">
              <RunPanel key={model.id} model={model} engine={engine} engineFailed={engineFailed} onShowModel={showModel} />
            </section>
          )}
        </div>
        {hydrated && model && (
          <aside className="w-80 shrink-0 space-y-6 overflow-y-auto border-l p-3">
            <Inspector
              model={model}
              selectedId={selectedId}
              check={selectedId ? byItem.get(selectedId) : undefined}
              onUpdate={(id, patch) => update(id, patch)}
              onLinkPolarity={(id, p) => setLinkPolarity(id, p)}
              onAddLink={(fromId, toId) => addLink(fromId, toId)}
              onSim={setSim}
              onShowModel={showModel}
              focusTimeUnits={focusTimeUnits}
              onRename={(title) => renameModel(model.id, title)}
              onDelete={() => deleteModel(model.id)}
            />
            {(engineFailed || checks.failed) && (
              <p className="text-xs text-slate-500">Unit checks aren't available right now. Names and links are still checked.</p>
            )}
            <LoopList model={model} activeLoopId={activeLoopId} onSelect={setActiveLoopId} />
          </aside>
        )}
      </main>
    </div>
  );
}
