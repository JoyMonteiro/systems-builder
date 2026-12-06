import { describe, expect, test } from 'vitest';
import { energyBalance } from '../../core/fixtures';
import { normaliseName } from '../../core/names';
import { finalValues } from './finalValues';

describe('finalValues', () => {
  const m = energyBalance();
  const stock = m.stocks[0];
  const key = normaliseName(stock.name);

  test('last value to 4 significant figures, with the stock units', () => {
    const rows = finalValues({ time: [0, 1], series: { [key]: [200, 287.987654] } }, m);
    expect(rows).toEqual([{ name: stock.name, value: '288.0', units: stock.units }]);
  });

  test.each([NaN, Infinity, -Infinity])('%s is not a number', (v) => {
    const rows = finalValues({ time: [0, 1], series: { [key]: [1, v] } }, m);
    expect(rows[0].value).toBe('not a number');
  });
});
