import { describe, expect, test } from 'vitest';
import { formatUnits, UNIT_TABLE_XML, unitsPerTime } from './units';

test('formatUnits', () => {
  expect(formatUnits('W/(m^2*K^4)')).toBe('W/(m²·K⁴)');
  expect(formatUnits('Year^-1')).toBe('Year⁻¹');
  expect(formatUnits('W/m^2')).toBe('W/m²');
});
test('unit table is exact', () => {
  expect(UNIT_TABLE_XML).toBe(
    '<model_units><unit name="Joule"><eqn>Watt*second</eqn><alias>J</alias></unit><unit name="Watt"><alias>W</alias></unit><unit name="second"><alias>s</alias></unit></model_units>',
  );
});

describe('unitsPerTime', () => {
  test.each([
    ['W*Year/m^2', 'Year', 'W/m²'],
    ['J', 's', 'J/s'],
    ['J', 'Year', 'J/Year'],
    ['m^3', 'Day', 'm³/Day'],
    ['J/(m^2*K)', 's', 'J/(m²·K·s)'],
    ['Year', 'Year', 'dimensionless'],
    ['dimensionless', 'Year', '1/Year'],
    ['kg*m/s', 's', 'kg·m/s²'],
  ])('%s per %s is %s', (u, t, out) => {
    expect(unitsPerTime(u, t)).toBe(out);
  });
  test('unit text it cannot read falls back to "per"', () => {
    expect(unitsPerTime('W/m^^2', 'Year')).toBe(`${formatUnits('W/m^^2')} per Year`);
  });
});
