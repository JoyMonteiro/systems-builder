import { expect, test } from 'vitest';
import { formatUnits, UNIT_TABLE_XML } from './units';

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
