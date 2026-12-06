import { useEffect, useState } from 'react';
import { Canvas } from './components/Canvas/Canvas';
import { Inspector } from './components/Side/Inspector';
import { LoopList } from './components/Side/LoopList';
import { findLoops } from './core/loops';
import { current, useModelStore } from './store/modelStore';

export default function App() {
  const hydrated = useModelStore((s) => s.hydrated);
  const currentId = useModelStore((s) => s.currentId);
  const storageFailed = useModelStore((s) => s.storageFailed);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [activeLoopId, setActiveLoopId] = useState<string | null>(null);
  const model = useModelStore(current);
  const update = useModelStore((s) => s.update);
  const setLinkPolarity = useModelStore((s) => s.setLinkPolarity);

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
  }, [hydrated]);

  return (
    <div className="flex h-screen flex-col">
      <header className="border-b px-4 py-2 font-semibold">systems-builder</header>
      {storageFailed && (
        <div role="alert" className="border-b border-amber-300 bg-amber-50 px-4 py-2 text-sm text-amber-900">
          Your saved models couldn't be read, so nothing you do now will be saved. Export your work as XMILE before
          closing.
        </div>
      )}
      <main className="flex min-h-0 flex-1">
        <div className="min-w-0 flex-1">
          {hydrated && currentId ? (
            <Canvas key={currentId} selectedId={selectedId} onSelect={setSelectedId} activeLoopId={activeLoopId} />
          ) : (
            <div className="flex h-full items-center justify-center text-slate-500">Loading…</div>
          )}
        </div>
        {hydrated && model && (
          <aside className="w-80 shrink-0 space-y-6 overflow-y-auto border-l p-3">
            <Inspector
              model={model}
              selectedId={selectedId}
              onUpdate={(id, patch) => update(id, patch)}
              onLinkPolarity={(id, p) => setLinkPolarity(id, p)}
            />
            <LoopList model={model} activeLoopId={activeLoopId} onSelect={setActiveLoopId} />
          </aside>
        )}
      </main>
    </div>
  );
}
