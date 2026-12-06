import { useEffect, useState } from 'react';
import { Canvas } from './components/Canvas/Canvas';
import { useModelStore } from './store/modelStore';

/** True once the persisted models have been read back from storage. */
function useHydrated(): boolean {
  const [hydrated, setHydrated] = useState(() => useModelStore.persist.hasHydrated());
  useEffect(() => {
    const unsub = useModelStore.persist.onFinishHydration(() => setHydrated(true));
    setHydrated(useModelStore.persist.hasHydrated());
    return unsub;
  }, []);
  return hydrated;
}

export default function App() {
  const hydrated = useHydrated();
  const currentId = useModelStore((s) => s.currentId);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [activeLoopId] = useState<string | null>(null);

  // Start with one model so the canvas has something to draw. Reads live state, so a
  // second run of the effect (StrictMode) doesn't add another.
  useEffect(() => {
    if (!hydrated) return;
    const s = useModelStore.getState();
    if (s.models.length === 0) s.newModel('Untitled model');
    else if (!s.models.some((m) => m.id === s.currentId)) s.selectModel(s.models[0].id);
  }, [hydrated]);

  return (
    <div className="flex h-screen flex-col">
      <header className="border-b px-4 py-2 font-semibold">systems-builder</header>
      <main className="min-h-0 flex-1">
        {hydrated && currentId ? (
          <Canvas key={currentId} selectedId={selectedId} onSelect={setSelectedId} activeLoopId={activeLoopId} />
        ) : (
          <div className="flex h-full items-center justify-center text-slate-500">Loading…</div>
        )}
      </main>
    </div>
  );
}
