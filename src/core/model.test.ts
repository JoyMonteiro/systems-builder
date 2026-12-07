import { describe, expect, test } from 'vitest';
import { emptyModel, linkHasSign, nodeById, sameIgnoringLayout } from './model';
import { energyBalance } from './fixtures';
import type { SbModel } from './model';

test('emptyModel has default sim and unique ids', () => {
  const a = emptyModel('A');
  const b = emptyModel('B');
  expect(a.title).toBe('A');
  expect(a.sim).toEqual({ start: 0, stop: 30, dt: 0.0833333, timeUnits: 'Year' });
  expect(a.stocks).toEqual([]);
  expect(a.id).not.toBe(b.id);
});

test('nodeById finds stocks, flows and parameters', () => {
  const m = energyBalance();
  expect(nodeById(m, 'stock-H')?.name).toBe('H');
  expect(nodeById(m, 'flow-emitted')?.name).toBe('emitted');
  expect(nodeById(m, 'param-C')?.name).toBe('C');
  expect(nodeById(m, 'nope')).toBeUndefined();
});

test('energyBalance options', () => {
  const m = energyBalance({ greenhouse: 0.5, dt: 0.1, emitted: 'sigma*H', greenhouseEqn: 'f', initial: '100' });
  expect(nodeById(m, 'param-f')).toMatchObject({ equation: '0.5' });
  expect(m.sim.dt).toBe(0.1);
  expect(nodeById(m, 'flow-emitted')).toMatchObject({ equation: 'sigma*H' });
  expect(nodeById(m, 'flow-greenhouse_return')).toMatchObject({ equation: 'f' });
  expect(nodeById(m, 'stock-H')).toMatchObject({ initial: '100' });
});

describe('sameIgnoringLayout', () => {
  test('moving stocks, parameters and clouds, or a new updatedAt, is not a change', () => {
    const a = energyBalance();
    const b = energyBalance();
    b.stocks[0].position = { x: 1, y: 2 };
    b.parameters[3].position = { x: 3, y: 4 };
    b.flows[0].from = { kind: 'cloud', position: { x: 5, y: 6 } };
    b.updatedAt = '2027-01-01T00:00:00.000Z';
    expect(sameIgnoringLayout(a, b)).toBe(true);
    expect(sameIgnoringLayout(a, a)).toBe(true);
  });
  test('key order does not matter', () => {
    const a = energyBalance();
    const b = energyBalance();
    const s = b.stocks[0];
    b.stocks[0] = { position: s.position, initial: s.initial, units: s.units, name: s.name, id: s.id };
    expect(sameIgnoringLayout(a, b)).toBe(true);
  });
  test.each<[string, (m: SbModel) => void]>([
    ['an equation', (m) => (m.flows[1].equation = 'sigma*(H/C)^3')],
    ['a start value', (m) => (m.stocks[0].initial = '100')],
    ['units', (m) => (m.parameters[0].units = 'W')],
    ['a name', (m) => (m.parameters[0].name = 'S0')],
    ['a parameter kind', (m) => (m.parameters[0].kind = 'relationship')],
    ['a flow end', (m) => (m.flows[0].to = { kind: 'cloud', position: { x: 0, y: 0 } })],
    ['a link', (m) => m.links.pop()],
    ['a polarity', (m) => (m.links[0].polarity = 'unset')],
    ['a new stock', (m) => m.stocks.push({ ...m.stocks[0], id: 'stock-2', name: 'H2' })],
    ['the sim specs', (m) => (m.sim.timeUnits = 'Day')],
    ['the time step', (m) => (m.sim.dt = 0.1)],
  ])('changing %s is a change', (_what, edit) => {
    const b = energyBalance();
    edit(b);
    expect(sameIgnoringLayout(energyBalance(), b)).toBe(false);
  });
});

test('linkHasSign: no sign on links from a fixed parameter, unless something links into it', () => {
  const m = energyBalance();
  const link = (id: string) => m.links.find((l) => l.id === id)!;
  expect(linkHasSign(m, link('link-sigma-emitted'))).toBe(false);
  const fromStock = m.links.find((l) => l.fromId.startsWith('stock-'))!;
  expect(linkHasSign(m, fromStock)).toBe(true);
  m.links.push({ id: 'link-H-sigma', fromId: 'stock-H', toId: 'param-sigma', polarity: 'unset' });
  expect(linkHasSign(m, link('link-sigma-emitted'))).toBe(true);
  m.parameters = m.parameters.map((p) => (p.id === 'param-sigma' ? { ...p, kind: 'relationship' } : p));
  m.links.pop();
  expect(linkHasSign(m, link('link-sigma-emitted'))).toBe(true);
});
