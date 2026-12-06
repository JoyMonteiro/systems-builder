import { expect, test } from 'vitest';
import { emptyModel, nodeById } from './model';
import { energyBalance } from './fixtures';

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
