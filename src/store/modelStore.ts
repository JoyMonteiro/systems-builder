import { v4 as uuid } from 'uuid';
import { create } from 'zustand';
import { createJSONStorage, persist, type PersistStorage, type StateStorage } from 'zustand/middleware';
import {
  emptyModel,
  type Flow,
  type FlowEnd,
  type Parameter,
  type ParameterKind,
  type Polarity,
  type Position,
  type SbModel,
  type SimSpec,
  type Stock,
} from '../core/model';
import { normaliseName } from '../core/names';
import { fromXmile, type ImportResult } from '../core/xmile';
import { idbStorage } from '../utils/idbStorage';
import { readOnly, reportWrites } from '../utils/persistGuards';
import { browserLocks, claimWriterLock, type LockRequester } from '../utils/tabLock';

export interface ModelState {
  models: SbModel[];
  currentId: string | null;
  /** True once reading saved models has finished, whether it worked or failed. Not persisted. */
  hydrated: boolean;
  /** True when reading saved models failed; nothing is saved for the rest of the session. Not persisted. */
  storageFailed: boolean;
  /** True when the last save failed (quota, private browsing, a blocked database). Not persisted. */
  saveFailed: boolean;
  /** True when another tab is the one that saves, so this tab saves nothing. Not persisted. */
  otherTab: boolean;
  newModel(title?: string): string;
  selectModel(id: string): void;
  renameModel(id: string, title: string): void;
  deleteModel(id: string): void;
  importModel(xml: string): ImportResult;
  addStock(p: Position): string;
  addParameter(p: Position, kind: ParameterKind): string;
  addFlow(from: FlowEnd, to: FlowEnd): string | null;
  addLink(fromId: string, toId: string): string | null;
  update(id: string, patch: Partial<Stock & Flow & Parameter>): void;
  setLinkPolarity(id: string, p: Polarity): void;
  cycleLinkPolarity(id: string): void;
  move(id: string, p: Position): void;
  remove(id: string): void;
  setSim(patch: Partial<SimSpec>): void;
}

export const current = (s: ModelState): SbModel | null => s.models.find((m) => m.id === s.currentId) ?? null;

// In environments without IndexedDB (node tests) fall back to a no-op storage.
const noStorage: StateStorage = { getItem: () => null, setItem: () => undefined, removeItem: () => undefined };

/** What is saved: the models and which one is open. */
type Saved = Pick<ModelState, 'models' | 'currentId'>;

function uniqueName(m: SbModel, base: string): string {
  const used = new Set([...m.stocks, ...m.flows, ...m.parameters].map((n) => normaliseName(n.name)));
  let n = 1;
  while (used.has(normaliseName(`${base} ${n}`))) n += 1;
  return `${base} ${n}`;
}

function pick<T extends object>(patch: object, keys: (keyof T)[]): Partial<T> {
  const out: Partial<T> = {};
  for (const k of keys) {
    if (k in patch) (out as Record<string, unknown>)[k as string] = (patch as Record<string, unknown>)[k as string];
  }
  return out;
}

const STOCK_KEYS: (keyof Stock)[] = ['name', 'units', 'initial', 'position'];
const FLOW_KEYS: (keyof Flow)[] = ['name', 'units', 'equation', 'from', 'to'];
const PARAM_KEYS: (keyof Parameter)[] = ['name', 'units', 'kind', 'equation', 'position'];
// Set from inside the store creator (which runs before hydration starts), so the
// rehydration callback can end hydration even when reading storage failed.
let endHydration: (readFailed: boolean) => void = () => undefined;
// Set from inside the store creator too; called with the outcome of every save.
let reportSave: (error: unknown) => void = () => undefined;

/** The storage saved models go through: JSON on top of `inner`, with every save's outcome reported. */
export function savedModelsStorage(inner: StateStorage): PersistStorage<Saved> {
  return reportWrites(createJSONStorage<Saved>(() => inner)!, (error) => reportSave(error));
}

/** How far from a deleted stock's position its freed flow ends land: inflow ends left, outflow ends right. */
export const FREED_CLOUD_OFFSET = 60;

const NEXT_POLARITY: Record<Polarity, Polarity> = { unset: 'same', same: 'opposite', opposite: 'unset' };

/** The title, or the first of "title 2", "title 3", … that no model has yet (case and outer spaces ignored). */
export function uniqueTitle(title: string, taken: string[]): string {
  const used = new Set(taken.map((t) => t.trim().toLowerCase()));
  if (!used.has(title.trim().toLowerCase())) return title;
  for (let n = 2; ; n++) {
    const next = `${title} ${n}`;
    if (!used.has(next.trim().toLowerCase())) return next;
  }
}

export const useModelStore = create<ModelState>()(
  persist(
    (set, get, api) => {
      endHydration = (readFailed) => {
        // After a failed read, stop saving for the session: the saved models may be intact (a
        // passing IndexedDB error), and writing this session's fresh state would overwrite them.
        if (readFailed) api.persist.setOptions({ storage: createJSONStorage(() => noStorage) });
        set({ hydrated: true, storageFailed: readFailed });
      };
      reportSave = (error) => {
        // Only flip the flag on a change: each set triggers another save, which would fail again.
        if (error) {
          console.error('Could not save models', error);
          if (!get().saveFailed) set({ saveFailed: true });
        } else if (get().saveFailed) {
          set({ saveFailed: false }); // a later save worked, and each save writes everything
        }
      };
      // Apply fn to the current model; stamps updatedAt. Returns false if there is no current model.
      const edit = (fn: (m: SbModel) => SbModel | null): boolean => {
        const m = current(get());
        if (!m) return false;
        const next = fn(m);
        if (!next) return false;
        const stamped = { ...next, updatedAt: new Date().toISOString() };
        set({ models: get().models.map((x) => (x.id === m.id ? stamped : x)) });
        return true;
      };

      return {
        models: [],
        currentId: null,
        hydrated: false,
        storageFailed: false,
        saveFailed: false,
        otherTab: false,

        newModel(title = 'Untitled model') {
          const m = emptyModel(uniqueTitle(title, get().models.map((x) => x.title)));
          set((s) => ({ models: [...s.models, m], currentId: s.currentId ?? m.id }));
          return m.id;
        },
        selectModel(id) {
          if (get().models.some((m) => m.id === id)) set({ currentId: id });
        },
        renameModel(id, title) {
          set((s) => ({
            models: s.models.map((m) => (m.id === id ? { ...m, title, updatedAt: new Date().toISOString() } : m)),
          }));
        },
        deleteModel(id) {
          set((s) => {
            const models = s.models.filter((m) => m.id !== id);
            const currentId = s.currentId === id ? (models[0]?.id ?? null) : s.currentId;
            return { models, currentId };
          });
        },
        importModel(xml) {
          const res = fromXmile(xml);
          if (res.ok) set((s) => ({ models: [...s.models, res.model], currentId: res.model.id }));
          return res;
        },

        addStock(position) {
          const id = uuid();
          edit((m) => ({
            ...m,
            stocks: [...m.stocks, { id, name: uniqueName(m, 'Stock'), units: '', initial: '', position }],
          }));
          return id;
        },
        addParameter(position, kind) {
          const id = uuid();
          edit((m) => ({
            ...m,
            parameters: [...m.parameters, { id, name: uniqueName(m, 'Parameter'), units: '', kind, equation: '', position }],
          }));
          return id;
        },
        addFlow(from, to) {
          const id = uuid();
          const ok = edit((m) => {
            if (from.kind === 'cloud' && to.kind === 'cloud') return null;
            if (from.kind === 'stock' && to.kind === 'stock' && from.stockId === to.stockId) return null;
            for (const e of [from, to]) {
              if (e.kind === 'stock' && !m.stocks.some((st) => st.id === e.stockId)) return null;
            }
            return { ...m, flows: [...m.flows, { id, name: uniqueName(m, 'Flow'), units: '', equation: '', from, to }] };
          });
          return ok ? id : null;
        },
        addLink(fromId, toId) {
          const id = uuid();
          const ok = edit((m) => {
            if (fromId === toId) return null;
            const fromOk = m.stocks.some((x) => x.id === fromId) || m.parameters.some((x) => x.id === fromId);
            const toOk =
              m.flows.some((x) => x.id === toId) || m.parameters.some((x) => x.id === toId && x.kind === 'relationship');
            if (!fromOk || !toOk) return null;
            if (m.links.some((l) => l.fromId === fromId && l.toId === toId)) return null;
            return { ...m, links: [...m.links, { id, fromId, toId, polarity: 'unset' }] };
          });
          return ok ? id : null;
        },

        update(id, patch) {
          edit((m) => {
            if (m.stocks.some((x) => x.id === id)) {
              const p = pick<Stock>(patch, STOCK_KEYS);
              return { ...m, stocks: m.stocks.map((x) => (x.id === id ? { ...x, ...p } : x)) };
            }
            if (m.flows.some((x) => x.id === id)) {
              const p = pick<Flow>(patch, FLOW_KEYS);
              return { ...m, flows: m.flows.map((x) => (x.id === id ? { ...x, ...p } : x)) };
            }
            if (m.parameters.some((x) => x.id === id)) {
              const p = pick<Parameter>(patch, PARAM_KEYS);
              return { ...m, parameters: m.parameters.map((x) => (x.id === id ? { ...x, ...p } : x)) };
            }
            return null;
          });
        },
        setLinkPolarity(id, polarity) {
          edit((m) =>
            m.links.some((l) => l.id === id)
              ? { ...m, links: m.links.map((l) => (l.id === id ? { ...l, polarity } : l)) }
              : null,
          );
        },
        cycleLinkPolarity(id) {
          edit((m) =>
            m.links.some((l) => l.id === id)
              ? { ...m, links: m.links.map((l) => (l.id === id ? { ...l, polarity: NEXT_POLARITY[l.polarity] } : l)) }
              : null,
          );
        },
        move(id, position) {
          edit((m) => {
            const end = /^(.*):(from|to)$/.exec(id);
            if (end) {
              const [, flowId, side] = end as unknown as [string, string, 'from' | 'to'];
              const f = m.flows.find((x) => x.id === flowId);
              if (!f || f[side].kind !== 'cloud') return null;
              return { ...m, flows: m.flows.map((x) => (x.id === flowId ? { ...x, [side]: { kind: 'cloud', position } } : x)) };
            }
            if (m.stocks.some((x) => x.id === id)) {
              return { ...m, stocks: m.stocks.map((x) => (x.id === id ? { ...x, position } : x)) };
            }
            if (m.parameters.some((x) => x.id === id)) {
              return { ...m, parameters: m.parameters.map((x) => (x.id === id ? { ...x, position } : x)) };
            }
            return null;
          });
        },
        remove(id) {
          edit((m) => {
            const links = m.links.filter((l) => l.fromId !== id && l.toId !== id);
            const stock = m.stocks.find((x) => x.id === id);
            if (stock) {
              // Offset the freed ends so an inflow's and an outflow's clouds don't land on top of each other.
              const free = (e: FlowEnd, dx: number): FlowEnd =>
                e.kind === 'stock' && e.stockId === id
                  ? { kind: 'cloud', position: { x: stock.position.x + dx, y: stock.position.y } }
                  : e;
              return {
                ...m,
                stocks: m.stocks.filter((x) => x.id !== id),
                flows: m.flows.map((f) => ({ ...f, from: free(f.from, FREED_CLOUD_OFFSET), to: free(f.to, -FREED_CLOUD_OFFSET) })),
                links,
              };
            }
            if (m.flows.some((x) => x.id === id)) return { ...m, flows: m.flows.filter((x) => x.id !== id), links };
            if (m.parameters.some((x) => x.id === id)) {
              return { ...m, parameters: m.parameters.filter((x) => x.id !== id), links };
            }
            if (m.links.some((l) => l.id === id)) return { ...m, links: m.links.filter((l) => l.id !== id) };
            return null;
          });
        },
        setSim(patch) {
          edit((m) => ({ ...m, sim: { ...m.sim, ...patch } }));
        },
      };
    },
    {
      name: 'systems-builder',
      version: 1,
      storage: savedModelsStorage(typeof indexedDB === 'undefined' ? noStorage : idbStorage),
      partialize: (s): Saved => ({ models: s.models, currentId: s.currentId }),
      // Without a migrate, zustand drops saved state whose version differs, and the next save then
      // erases every model. The saved shape has not changed since version 0, so pass it through.
      // When it does change, transform the old shape here.
      migrate: (persisted) => persisted as Saved,
      // Hydration waits for startPersistence, which first settles whether this tab may save.
      skipHydration: true,
      // zustand calls this on success and on failure (a failed read never sets hasHydrated), so
      // ending hydration here means the app never waits for ever on unreadable storage.
      onRehydrateStorage: () => (_state, error) => {
        if (error) console.error('Could not read saved models', error);
        endHydration(!!error);
      },
    },
  ),
);

/**
 * Read the saved models, once this tab knows whether it may save. Call once at start-up.
 * If another tab holds the lock, this tab still reads (and lets the student look, edit and export)
 * but writes nothing, from before hydration on: not even a migrated copy of what it read.
 */
export async function startPersistence(locks: LockRequester | undefined = browserLocks()): Promise<void> {
  if ((await claimWriterLock(locks)) === 'reader') {
    const { storage } = useModelStore.persist.getOptions();
    if (storage) useModelStore.persist.setOptions({ storage: readOnly(storage) });
    useModelStore.setState({ otherTab: true });
  }
  await useModelStore.persist.rehydrate();
}
