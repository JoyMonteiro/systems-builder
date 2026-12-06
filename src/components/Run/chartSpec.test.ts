import { describe, expect, test } from 'vitest';
import { energyBalance } from '../../core/fixtures';
import { chartSpec } from './chartSpec';
import { finalValues } from './finalValues';

describe('chartSpec', () => {
  test('draws a run with the model it ran, whatever the live model became', () => {
    const ran = energyBalance();
    const snap = { result: { time: [0, 1], series: { h: [1, 2] } }, model: ran };
    const before = { spec: chartSpec(snap), table: finalValues(snap.result, snap.model) };
    // Later edits to the live model: a copy with units, names and time units changed.
    const live = structuredClone(ran);
    live.stocks[0].units = 'K';
    live.stocks[0].name = 'Heat';
    live.sim.timeUnits = 'days';
    expect(chartSpec(snap)).toEqual(before.spec);
    expect(before.spec.lines.map((l) => l.label)).toEqual(['H']);
    expect(before.spec.axes[0].label).toBe('W·Year/m²');
    expect(before.table[0]).toMatchObject({ name: 'H', value: '2.000' });
  });

  test('one axis per distinct units text, alternating sides', () => {
    const m = energyBalance();
    m.stocks.push({ ...m.stocks[0], id: 's2', name: 'G', units: ' W*Year/m^2 ' }, { ...m.stocks[0], id: 's3', name: 'R', units: 'm^3' });
    const spec = chartSpec({ result: { time: [0], series: { h: [1], g: [1], r: [1] } }, model: m });
    expect(spec.axes.map((a) => [a.scale, a.side])).toEqual([['u0', 3], ['u1', 1]]);
    expect(spec.lines.map((l) => l.scale)).toEqual(['u0', 'u0', 'u1']);
  });
});
