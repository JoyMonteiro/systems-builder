import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { createJSONStorage, type StateStorage } from 'zustand/middleware';
import { energyBalance } from '../core/fixtures';
import { toXmile } from '../core/xmile';
import { current, useModelStore } from './modelStore';

const mem = new Map<string, string>();
const memoryStorage: StateStorage = {
  getItem: (k) => mem.get(k) ?? null,
  setItem: (k, v) => void mem.set(k, v),
  removeItem: (k) => void mem.delete(k),
};
useModelStore.persist.setOptions({ storage: createJSONStorage(() => memoryStorage) });

const get = () => useModelStore.getState();
let s = get();
const p = { x: 1, y: 2 };
const q = { x: 3, y: 4 };

beforeEach(() => {
  useModelStore.setState({ models: [energyBalance()], currentId: 'fixture-energy-balance' });
  s = get();
});

test('deleting a stock turns its flow ends into clouds and drops its links', () => {
  s.remove('stock-H');
  const m = current(get())!;
  expect(m.stocks).toHaveLength(0);
  expect(m.flows.every((f) => f.from.kind === 'cloud' && f.to.kind === 'cloud')).toBe(true);
  const emitted = m.flows.find((f) => f.id === 'flow-emitted')!;
  // H was at (400, 250): the outflow's freed end goes right of it, the inflow's left.
  expect(emitted.from).toEqual({ kind: 'cloud', position: { x: 460, y: 250 } });
  expect(m.flows.find((f) => f.id === 'flow-absorbed')!.to).toEqual({ kind: 'cloud', position: { x: 340, y: 250 } });
  expect(m.links.some((l) => l.fromId === 'stock-H' || l.toId === 'stock-H')).toBe(false);
  expect(m.updatedAt).not.toBe('2026-12-05T00:00:00.000Z');
});

test('removing a flow drops links into it', () => {
  s.remove('flow-emitted');
  const m = current(get())!;
  expect(m.flows.some((f) => f.id === 'flow-emitted')).toBe(false);
  expect(m.links.some((l) => l.toId === 'flow-emitted')).toBe(false);
  expect(m.links).toHaveLength(6);
});

test('removing a parameter drops its links', () => {
  s.remove('param-sigma');
  const m = current(get())!;
  expect(m.parameters.some((x) => x.id === 'param-sigma')).toBe(false);
  expect(m.links.some((l) => l.fromId === 'param-sigma')).toBe(false);
  expect(m.links).toHaveLength(7);
});

test('a flow needs at least one stock', () => {
  expect(s.addFlow({ kind: 'cloud', position: p }, { kind: 'cloud', position: q })).toBeNull();
  expect(s.addFlow({ kind: 'stock', stockId: 'stock-H' }, { kind: 'stock', stockId: 'stock-H' })).toBeNull();
  expect(s.addFlow({ kind: 'stock', stockId: 'nope' }, { kind: 'cloud', position: q })).toBeNull();
  const id = s.addFlow({ kind: 'stock', stockId: 'stock-H' }, { kind: 'cloud', position: q });
  const f = current(get())!.flows.find((x) => x.id === id)!;
  expect(f).toMatchObject({ name: 'Flow 1', units: '', equation: '' });
});

test('links only into flows and relationship parameters', () => {
  expect(s.addLink('stock-H', 'param-S')).toBeNull();
  expect(s.addLink('flow-emitted', 'flow-absorbed')).toBeNull();
  expect(s.addLink('stock-H', 'flow-emitted')).toBeNull(); // duplicate
  expect(s.addLink('stock-H', 'stock-H')).toBeNull();
  expect(s.addLink('ghost', 'flow-emitted')).toBeNull();
  const r = s.addParameter(p, 'relationship');
  const id = s.addLink('stock-H', r);
  expect(id).not.toBeNull();
  expect(current(get())!.links.find((l) => l.id === id)).toMatchObject({ fromId: 'stock-H', toId: r, polarity: 'unset' });
  expect(s.addLink('param-S', 'flow-emitted')).not.toBeNull();
});

test('import failure leaves the models unchanged', () => {
  const before = get();
  const res = s.importModel('<not xml');
  expect(res.ok).toBe(false);
  expect(get().models).toBe(before.models);
  expect(get().currentId).toBe(before.currentId);
});

test('import success adds and selects', () => {
  const res = s.importModel(toXmile(energyBalance()));
  expect(res.ok).toBe(true);
  expect(get().models).toHaveLength(2);
  expect(get().currentId).toBe(res.ok ? res.model.id : '');
});

test('polarity cycles unset → same → opposite → unset', () => {
  const id = 'link-S-absorbed';
  s.setLinkPolarity(id, 'unset');
  const pol = () => current(get())!.links.find((l) => l.id === id)!.polarity;
  expect(pol()).toBe('unset');
  s.cycleLinkPolarity(id);
  expect(pol()).toBe('same');
  s.cycleLinkPolarity(id);
  expect(pol()).toBe('opposite');
  s.cycleLinkPolarity(id);
  expect(pol()).toBe('unset');
});

test('new names are unique', () => {
  const a = s.addStock(p);
  const b = s.addStock(q);
  const m = current(get())!;
  expect(m.stocks.find((x) => x.id === a)).toMatchObject({ name: 'Stock 1', units: '', initial: '', position: p });
  expect(m.stocks.find((x) => x.id === b)!.name).toBe('Stock 2');
  s.update(a, { name: 'x' });
  const c = s.addStock(p);
  expect(current(get())!.stocks.find((x) => x.id === c)!.name).toBe('Stock 1');
  const p1 = s.addParameter(p, 'fixed');
  const p2 = s.addParameter(p, 'relationship');
  const ps = current(get())!.parameters;
  expect(ps.find((x) => x.id === p1)).toMatchObject({ name: 'Parameter 1', kind: 'fixed', units: '', equation: '' });
  expect(ps.find((x) => x.id === p2)!.name).toBe('Parameter 2');
});

test('update routes by kind and ignores id and foreign fields', () => {
  s.update('flow-emitted', { equation: 'H', initial: '5', id: 'zzz' } as never);
  s.update('stock-H', { initial: '7', equation: 'bad' });
  s.update('param-S', { kind: 'relationship' });
  const m = current(get())!;
  const f = m.flows.find((x) => x.id === 'flow-emitted')!;
  expect(f.equation).toBe('H');
  expect('initial' in f).toBe(false);
  expect(m.stocks[0].initial).toBe('7');
  expect('equation' in m.stocks[0]).toBe(false);
  expect(m.parameters.find((x) => x.id === 'param-S')!.kind).toBe('relationship');
  expect(m.links.some((l) => l.fromId === 'param-S')).toBe(true);
});

test('move nodes and cloud ends', () => {
  s.move('stock-H', p);
  s.move('param-S', q);
  s.move('flow-emitted:to', q);
  s.move('flow-emitted:from', p); // stock end: no-op
  const m = current(get())!;
  expect(m.stocks[0].position).toEqual(p);
  expect(m.parameters.find((x) => x.id === 'param-S')!.position).toEqual(q);
  const f = m.flows.find((x) => x.id === 'flow-emitted')!;
  expect(f.to).toEqual({ kind: 'cloud', position: q });
  expect(f.from).toEqual({ kind: 'stock', stockId: 'stock-H' });
});

test('model lifecycle', () => {
  useModelStore.setState({ models: [], currentId: null });
  const a = get().newModel('A');
  expect(get().currentId).toBe(a);
  const b = get().newModel();
  expect(get().currentId).toBe(a);
  get().renameModel(b, 'B');
  expect(get().models.find((m) => m.id === b)!.title).toBe('B');
  get().selectModel(b);
  get().setSim({ stop: 99 });
  expect(current(get())!.sim.stop).toBe(99);
  get().deleteModel(b);
  expect(get().currentId).toBe(a);
  get().deleteModel(a);
  expect(get().currentId).toBeNull();
  expect(current(get())).toBeNull();
});

describe('hydration', () => {
  afterEach(() => {
    useModelStore.persist.setOptions({ storage: createJSONStorage(() => memoryStorage) });
    useModelStore.setState({ storageFailed: false });
  });
  const failing = (getItem: StateStorage['getItem']): StateStorage => ({ ...memoryStorage, getItem });

  test('ends when the saved models are read', async () => {
    useModelStore.setState({ hydrated: false });
    await useModelStore.persist.rehydrate();
    expect(get().hydrated).toBe(true);
  });
  test('ends even when storage rejects', async () => {
    const err = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    useModelStore.persist.setOptions({ storage: createJSONStorage(() => failing(() => Promise.reject(new Error('no idb')))) });
    useModelStore.setState({ hydrated: false });
    await useModelStore.persist.rehydrate();
    expect(get().hydrated).toBe(true);
    expect(useModelStore.persist.hasHydrated()).toBe(false); // zustand's own flag stays false, hence ours
    err.mockRestore();
  });
  test('after a failed read, edits are not saved (so the saved models survive)', async () => {
    const err = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const setItem = vi.fn();
    useModelStore.persist.setOptions({
      storage: createJSONStorage(() => ({ ...failing(() => Promise.reject(new Error('no idb'))), setItem })),
    });
    await useModelStore.persist.rehydrate();
    expect(get().storageFailed).toBe(true);
    setItem.mockClear();
    get().newModel();
    get().addStock(p);
    expect(setItem).not.toHaveBeenCalled();
    err.mockRestore();
  });
  test('after a good read, edits are saved', async () => {
    const setItem = vi.fn();
    useModelStore.persist.setOptions({ storage: createJSONStorage(() => ({ ...memoryStorage, setItem })) });
    await useModelStore.persist.rehydrate();
    expect(get().storageFailed).toBe(false);
    get().addStock(p);
    expect(setItem).toHaveBeenCalled();
  });
  test('ends even when the saved text is not JSON', async () => {
    const err = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    useModelStore.persist.setOptions({ storage: createJSONStorage(() => failing(() => '{not json')) });
    useModelStore.setState({ hydrated: false });
    await useModelStore.persist.rehydrate();
    expect(get().hydrated).toBe(true);
    err.mockRestore();
  });
});
