import { expect, test } from 'vitest';
import { energyBalance, reservoir } from './fixtures';
import { emptyModel } from './model';
import { runBlockers } from './runnable';

test('fixtures are runnable', () => {
  expect(runBlockers(energyBalance())).toEqual([]);
  expect(runBlockers(reservoir())).toEqual([]);
});

test('no stock', () => {
  expect(runBlockers(emptyModel('x'))).toEqual(['Add at least one stock.']);
});

test('empty equations, start values and fixed values', () => {
  const m = energyBalance();
  m.stocks[0].initial = ' ';
  m.flows[1].equation = '';
  m.parameters[0].equation = '';
  expect(runBlockers(m)).toEqual(['H has no equation yet.', 'emitted has no equation yet.', 'S has no equation yet.']);
});

test('relationship parameter with no equation', () => {
  const m = energyBalance();
  m.parameters.push({ id: 'r', name: 'ratio', units: '', kind: 'relationship', equation: '', position: { x: 0, y: 0 } });
  expect(runBlockers(m)).toEqual(['ratio has no equation yet.']);
});

test('fixed parameter not a number', () => {
  const m = energyBalance();
  m.parameters[1].equation = '0.3*2';
  expect(runBlockers(m)).toEqual(['albedo is a fixed parameter but isn\'t a number.']);
});

test('flow touching no stock', () => {
  const m = energyBalance();
  m.flows[0].to = { kind: 'cloud', position: { x: 0, y: 0 } };
  expect(runBlockers(m)).toEqual(["absorbed doesn't fill or drain any stock."]);
});

test('sim specs', () => {
  const m = energyBalance();
  m.sim.dt = 0;
  m.sim.stop = 0;
  expect(runBlockers(m)).toEqual(['The time step must be more than zero.', 'Stop must be after start.']);
});

test('order: stock first, then items in model order, then sim specs', () => {
  const m = emptyModel('x');
  m.flows.push({ id: 'f', name: 'drip', units: '', equation: '', from: { kind: 'cloud', position: { x: 0, y: 0 } }, to: { kind: 'cloud', position: { x: 1, y: 0 } } });
  m.parameters.push({ id: 'p', name: 'k', units: '', kind: 'fixed', equation: 'abc', position: { x: 0, y: 0 } });
  m.sim.dt = -1;
  expect(runBlockers(m)).toEqual([
    'Add at least one stock.',
    'drip has no equation yet.',
    "drip doesn't fill or drain any stock.",
    "k is a fixed parameter but isn't a number.",
    'The time step must be more than zero.',
  ]);
});

test('two items with the same name: once per clashing name, in the first item\'s spelling', () => {
  const m = energyBalance();
  m.parameters[0].name = 'Albedo'; // S → Albedo: clashes with albedo
  m.parameters[2].name = 'c '; // sigma → "c ": clashes with C
  m.parameters.push({ id: 'p-albedo-3', name: 'ALBEDO', units: '', kind: 'fixed', equation: '1', position: { x: 0, y: 0 } });
  expect(runBlockers(m)).toEqual(['Two items are both called Albedo.', 'Two items are both called c.']);
});

test('the first item in model order (stocks, flows, parameters) names the clash', () => {
  const m = energyBalance();
  m.parameters[0].name = 'h';
  expect(runBlockers(m)).toEqual(['Two items are both called H.']);
});

test('an item with no name: said once, and its other blockers wait for a name', () => {
  const m = energyBalance();
  m.parameters[0].name = ' ';
  m.parameters[0].equation = '';
  m.flows[0].name = '';
  expect(runBlockers(m)).toEqual(['An item has no name.']);
});

test('blank time units', () => {
  const m = energyBalance();
  m.sim.timeUnits = ' ';
  expect(runBlockers(m)).toEqual(['Give the time a unit (e.g. Year).']);
});

test('order: stock, names, items, sim specs', () => {
  const m = emptyModel('x');
  m.parameters.push({ id: 'p1', name: 'k', units: '', kind: 'fixed', equation: 'abc', position: { x: 0, y: 0 } });
  m.parameters.push({ id: 'p2', name: 'K', units: '', kind: 'fixed', equation: '1', position: { x: 0, y: 0 } });
  m.parameters.push({ id: 'p3', name: '', units: '', kind: 'fixed', equation: '1', position: { x: 0, y: 0 } });
  m.sim.stop = -1;
  m.sim.timeUnits = '';
  expect(runBlockers(m)).toEqual([
    'Add at least one stock.',
    'An item has no name.',
    'Two items are both called k.',
    "k is a fixed parameter but isn't a number.",
    'Stop must be after start.',
    'Give the time a unit (e.g. Year).',
  ]);
});
