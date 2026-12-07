import { expect, test } from 'vitest';
import { energyBalance } from './fixtures';
import { flowUnitsHint } from './flowUnits';
import { emptyModel, type SbModel } from './model';

const pos = { x: 0, y: 0 };
function twoStocks(u1 = 'J', u2 = 'J', time = 'Year'): SbModel {
  const m = emptyModel('t');
  m.sim.timeUnits = time;
  m.stocks = [
    { id: 's1', name: 'S1', units: u1, initial: '1', position: pos },
    { id: 's2', name: 'S2', units: u2, initial: '1', position: pos },
  ];
  m.flows = [{ id: 'f', name: 'cool', units: '', equation: '', from: { kind: 'stock', stockId: 's1' }, to: { kind: 'stock', stockId: 's2' } }];
  return m;
}

test('a flow between two stocks', () => {
  const m = twoStocks();
  expect(flowUnitsHint(m, m.flows[0])).toBe('Drains S1 and fills S2, so it should come out in J per Year.');
});

test('a flow into a stock from a cloud, units in display form', () => {
  const m = energyBalance();
  const absorbed = m.flows.find((f) => f.name === 'absorbed')!;
  expect(flowUnitsHint(m, absorbed)).toBe('Fills H, so it should come out in W·Year/m² per Year.');
});

test('a flow out to a cloud follows the time units', () => {
  const m = twoStocks('J', 'J', 's');
  m.flows[0].to = { kind: 'cloud', position: pos };
  expect(flowUnitsHint(m, m.flows[0])).toBe('Drains S1, so it should come out in J per s.');
});

test('missing units and time units', () => {
  expect(flowUnitsHint(twoStocks('J', 'J', ' '), twoStocks().flows[0])).toBe(
    'Drains S1 and fills S2, so it should come out in J per time unit.',
  );
  const m = twoStocks('', '');
  expect(flowUnitsHint(m, m.flows[0])).toBe("Drains S1 and fills S2, so it should come out in the stock's units per Year.");
});

test('stocks with different units', () => {
  const m = twoStocks('J', 'kg');
  expect(flowUnitsHint(m, m.flows[0])).toBe(
    'Drains S1 and fills S2, but those stocks have different units, so no flow units can match both.',
  );
});
