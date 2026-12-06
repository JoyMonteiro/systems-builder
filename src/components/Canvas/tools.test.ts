import { describe, expect, test } from 'vitest';
import { energyBalance } from '../../core/fixtures';
import type { SbModel } from '../../core/model';
import { decide, REFUSE, type Pending } from './tools';

const at = { x: 10, y: 20 };
const relationship = (): SbModel => {
  const m = energyBalance();
  m.parameters.push({ id: 'param-ice', name: 'ice', units: '', kind: 'relationship', equation: '', position: at });
  return m;
};

describe('select and placement tools', () => {
  const m = energyBalance();
  test('select: canvas clears the selection; items select, movable ones drag', () => {
    expect(decide('select', null, { kind: 'canvas', at }, m)).toEqual({ do: 'select', id: null });
    expect(decide('select', null, { kind: 'stock', id: 'stock-H' }, m)).toEqual({ do: 'select', id: 'stock-H', drag: 'stock-H' });
    expect(decide('select', null, { kind: 'flow', id: 'flow-absorbed' }, m)).toEqual({ do: 'select', id: 'flow-absorbed' });
    expect(decide('select', null, { kind: 'cloud', flowId: 'flow-absorbed', side: 'from' }, m)).toEqual({
      do: 'select', id: 'flow-absorbed', drag: 'flow-absorbed:from',
    });
  });
  test('placement tools place on the canvas and select items elsewhere', () => {
    expect(decide('stock', null, { kind: 'canvas', at }, m)).toEqual({ do: 'place', kind: 'stock', at });
    expect(decide('fixed', null, { kind: 'canvas', at }, m)).toEqual({ do: 'place', kind: 'fixed', at });
    expect(decide('relationship', null, { kind: 'canvas', at }, m)).toEqual({ do: 'place', kind: 'relationship', at });
    expect(decide('stock', null, { kind: 'parameter', id: 'param-S' }, m)).toEqual({ do: 'select', id: 'param-S', drag: 'param-S' });
  });
});

describe('flow tool', () => {
  const m = energyBalance();
  const fromCloud: Pending = { tool: 'flow', from: { kind: 'cloud', position: at } };
  const fromH: Pending = { tool: 'flow', from: { kind: 'stock', stockId: 'stock-H' } };
  test('starts at a stock or a cloud on the canvas', () => {
    expect(decide('flow', null, { kind: 'stock', id: 'stock-H' }, m)).toEqual({ do: 'pending', pending: fromH });
    expect(decide('flow', null, { kind: 'canvas', at }, m)).toEqual({ do: 'pending', pending: fromCloud });
    expect(decide('flow', null, { kind: 'parameter', id: 'param-S' }, m)).toEqual({ do: 'refuse', hint: REFUSE.flowStart });
  });
  test('ends at a stock or a cloud', () => {
    expect(decide('flow', fromCloud, { kind: 'stock', id: 'stock-H' }, m)).toEqual({
      do: 'addFlow', from: { kind: 'cloud', position: at }, to: { kind: 'stock', stockId: 'stock-H' },
    });
    expect(decide('flow', fromH, { kind: 'canvas', at }, m)).toEqual({
      do: 'addFlow', from: { kind: 'stock', stockId: 'stock-H' }, to: { kind: 'cloud', position: at },
    });
  });
  test('refuses cloud to cloud, a stock to itself, and other ends', () => {
    expect(decide('flow', fromCloud, { kind: 'canvas', at }, m)).toEqual({ do: 'refuse', hint: REFUSE.flowNoStock });
    expect(decide('flow', fromH, { kind: 'stock', id: 'stock-H' }, m)).toEqual({ do: 'refuse', hint: REFUSE.flowSameStock });
    expect(decide('flow', fromH, { kind: 'flow', id: 'flow-absorbed' }, m)).toEqual({ do: 'refuse', hint: REFUSE.flowEnd });
  });
});

describe('link tool', () => {
  const fromS: Pending = { tool: 'link', fromId: 'param-S' };
  test('starts at a stock or a parameter only', () => {
    const m = energyBalance();
    expect(decide('link', null, { kind: 'parameter', id: 'param-S' }, m)).toEqual({ do: 'pending', pending: fromS });
    expect(decide('link', null, { kind: 'flow', id: 'flow-absorbed' }, m)).toEqual({ do: 'refuse', hint: REFUSE.linkSource });
    expect(decide('link', null, { kind: 'canvas', at }, m)).toEqual({ do: 'none' });
  });
  test('goes into a flow or a relationship parameter', () => {
    const m = relationship();
    m.links = [];
    expect(decide('link', fromS, { kind: 'flow', id: 'flow-absorbed' }, m)).toEqual({
      do: 'addLink', fromId: 'param-S', toId: 'flow-absorbed',
    });
    expect(decide('link', fromS, { kind: 'parameter', id: 'param-ice' }, m)).toEqual({
      do: 'addLink', fromId: 'param-S', toId: 'param-ice',
    });
  });
  test('refuses a fixed parameter, a stock or a cloud with the exact hint', () => {
    const m = energyBalance();
    const hint = 'A link goes into a flow or a relationship parameter';
    expect(decide('link', fromS, { kind: 'parameter', id: 'param-albedo' }, m)).toEqual({ do: 'refuse', hint });
    expect(decide('link', fromS, { kind: 'stock', id: 'stock-H' }, m)).toEqual({ do: 'refuse', hint });
    expect(decide('link', fromS, { kind: 'cloud', flowId: 'flow-absorbed', side: 'from' }, m)).toEqual({ do: 'refuse', hint });
  });
  test('refuses a duplicate; canvas or the source again cancels', () => {
    const m = energyBalance();
    expect(decide('link', fromS, { kind: 'flow', id: 'flow-absorbed' }, m)).toEqual({ do: 'refuse', hint: REFUSE.linkDuplicate });
    expect(decide('link', fromS, { kind: 'canvas', at }, m)).toEqual({ do: 'pending', pending: null });
    expect(decide('link', fromS, { kind: 'parameter', id: 'param-S' }, m)).toEqual({ do: 'pending', pending: null });
  });
});

describe('links and badges', () => {
  const m = energyBalance();
  const link = { kind: 'link', id: 'link-S-absorbed', at } as const;
  const badge = { kind: 'badge', id: 'link-S-absorbed', at } as const;
  test('select: a link selects, a badge cycles', () => {
    expect(decide('select', null, link, m)).toEqual({ do: 'select', id: 'link-S-absorbed' });
    expect(decide('select', null, badge, m)).toEqual({ do: 'cycle', id: 'link-S-absorbed' });
  });
  test('drawing tools treat them as empty canvas at the press point', () => {
    expect(decide('stock', null, link, m)).toEqual({ do: 'place', kind: 'stock', at });
    expect(decide('flow', null, badge, m)).toEqual({ do: 'pending', pending: { tool: 'flow', from: { kind: 'cloud', position: at } } });
    // A badge press while a link is pending cancels it (as empty canvas does), and never cycles.
    expect(decide('link', { tool: 'link', fromId: 'param-S' }, badge, m)).toEqual({ do: 'pending', pending: null });
  });
});
