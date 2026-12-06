import { describe, expect, test } from 'vitest';
import { describeLoop, findLoops } from './loops';
import { energyBalance, reservoir } from './fixtures';
import type { SbModel } from './model';

function withIceRelationship(): SbModel {
  const m = energyBalance();
  m.parameters = m.parameters.map((p) => (p.id === 'param-albedo' ? { ...p, kind: 'relationship', equation: '0.3+0.4*ice_fraction' } : p));
  m.parameters.push({ id: 'param-ice_fraction', name: 'ice_fraction', units: 'dimensionless', kind: 'relationship', equation: '1-H/4000', position: { x: 0, y: 0 } });
  m.links.push({ id: 'link-H-ice_fraction', fromId: 'stock-H', toId: 'param-ice_fraction', polarity: 'opposite' });
  m.links.push({ id: 'link-ice_fraction-albedo', fromId: 'param-ice_fraction', toId: 'param-albedo', polarity: 'same' });
  return m;
}

describe('findLoops', () => {
  test('Planck loop is balancing through H', () => {
    const loops = findLoops(energyBalance());
    const planck = loops.find((l) => l.nodeIds.includes('flow-emitted'))!;
    expect(planck.type).toBe('balancing');
    expect(describeLoop(energyBalance(), planck)).toBe('Balancing, through H');
  });

  test('greenhouse return loop is reinforcing', () => {
    const m = energyBalance();
    const gh = findLoops(m).find((l) => l.nodeIds.includes('flow-greenhouse_return'))!;
    expect(gh.type).toBe('reinforcing');
    expect(gh.stockIds).toEqual(['stock-H']);
    expect(describeLoop(m, gh)).toBe('Reinforcing, through H');
  });

  test('energy balance has exactly two loops, each once', () => {
    const loops = findLoops(energyBalance());
    expect(loops).toHaveLength(2);
    expect(new Set(loops.map((l) => l.id)).size).toBe(2);
    expect(loops.map((l) => l.id).sort()).toEqual(['flow-emitted|stock-H', 'flow-greenhouse_return|stock-H']);
  });

  test('absorbed sunlight is in no loop', () => {
    expect(findLoops(energyBalance()).some((l) => l.nodeIds.includes('flow-absorbed'))).toBe(false);
  });

  test('ice as a relationship: reinforcing, through H only', () => {
    const m = withIceRelationship();
    const ice = findLoops(m).find((l) => l.nodeIds.includes('param-ice_fraction'))!;
    expect(ice.type).toBe('reinforcing');
    expect(ice.stockIds).toEqual(['stock-H']);
    expect(describeLoop(m, ice)).toBe('Reinforcing, through H');
  });

  test('ice as a stock: reinforcing, through H and ice cover', () => {
    const m = energyBalance();
    m.stocks.push({ id: 'stock-ice_cover', name: 'ice cover', units: 'dimensionless', initial: '0.1', position: { x: 0, y: 0 } });
    m.flows.push({
      id: 'flow-freezing',
      name: 'freezing',
      units: '1/Year',
      equation: '0.01',
      from: { kind: 'cloud', position: { x: 0, y: 0 } },
      to: { kind: 'stock', stockId: 'stock-ice_cover' },
    });
    m.parameters = m.parameters.map((p) => (p.id === 'param-albedo' ? { ...p, kind: 'relationship', equation: '0.3+0.4*ice_cover' } : p));
    m.links.push({ id: 'link-H-freezing', fromId: 'stock-H', toId: 'flow-freezing', polarity: 'opposite' });
    m.links.push({ id: 'link-ice_cover-albedo', fromId: 'stock-ice_cover', toId: 'param-albedo', polarity: 'same' });
    const ice = findLoops(m).find((l) => l.nodeIds.includes('stock-ice_cover'))!;
    expect(ice.type).toBe('reinforcing');
    expect(ice.stockIds).toEqual(['stock-H', 'stock-ice_cover']);
    expect(describeLoop(m, ice)).toBe('Reinforcing, through H and ice cover');
  });

  test('an unset link makes the loop sign unknown', () => {
    const m = energyBalance();
    m.links = m.links.map((l) => (l.id === 'link-H-emitted' ? { ...l, polarity: 'unset' } : l));
    const planck = findLoops(m).find((l) => l.nodeIds.includes('flow-emitted'))!;
    expect(planck.type).toBe('unknown');
    expect(describeLoop(m, planck)).toBe('Sign unknown, through H');
  });

  test('a flow between two stocks links both', () => {
    const m = reservoir();
    const loops = findLoops(m);
    expect(loops).toHaveLength(1);
    expect(loops[0].type).toBe('balancing');
    expect(loops[0].stockIds).toEqual(['stock-reservoir']);
    expect(describeLoop(m, loops[0])).toBe('Balancing, through reservoir');
  });

  test('three stocks are joined with commas and "and"', () => {
    const m = energyBalance();
    const loop = { id: 'x', nodeIds: [], stockIds: ['stock-H', 'stock-H', 'stock-H'], type: 'balancing' as const };
    expect(describeLoop(m, loop)).toBe('Balancing, through H, H and H');
  });
});
