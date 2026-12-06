import { describe, expect, test } from 'vitest';
import { createSimlinEngine } from './engine';
import { energyBalance, reservoir } from './fixtures';
import { studentMessage } from './issues';
import { normaliseName } from './names';

const engine = createSimlinEngine();
const finalT = async (m: ReturnType<typeof energyBalance>) => {
  const h = (await engine.run(m)).series.h;
  return h[h.length - 1] / 13.3;
};

describe('energy balance', () => {
  test('base model: no issues, 287.99 K', async () => {
    expect(await engine.check(energyBalance())).toEqual([]);
    expect(await finalT(energyBalance())).toBeCloseTo(287.99, 1);
  });
  test('f = 0: 254.57 K', async () => {
    expect(await finalT(energyBalance({ greenhouse: 0 }))).toBeCloseTo(254.57, 1);
  });
  test('half time step: same answer', async () => {
    expect(await finalT(energyBalance({ dt: 0.0416667 }))).toBeCloseTo(287.99, 1);
  });
  test('time runs from start to stop', async () => {
    const r = await engine.run(energyBalance());
    expect(r.time[0]).toBe(0);
    expect(r.time[r.time.length - 1]).toBeCloseTo(30, 3);
    expect(r.series.h.length).toBe(r.time.length);
    expect(Object.keys(r.series)).toEqual(['h']);
  });
  test('sigma*(H/C)^3 is flagged on emitted', async () => {
    const issues = await engine.check(energyBalance({ emitted: 'sigma*(H/C)^3' }));
    expect(issues).toContainEqual(expect.objectContaining({ kind: 'units-equation', name: 'emitted', cameTo: 'watt/k/m^2' }));
    expect(issues).toHaveLength(1);
  });
  test('sigma*(H/C)^3: what it came to, in the spelling of the model', async () => {
    const m = energyBalance({ emitted: 'sigma*(H/C)^3' });
    const [issue] = await engine.check(m);
    expect(studentMessage(issue, m).detail).toBe('It came to W/K/m².');
  });
  test('sigma*H^4 is flagged', async () => {
    const issues = await engine.check(energyBalance({ emitted: 'sigma*H^4' }));
    expect(issues).toContainEqual(expect.objectContaining({ kind: 'units-equation', name: 'emitted' }));
  });
  test('f + sigma*(H/C)^4 is flagged as operands', async () => {
    const issues = await engine.check(energyBalance({ greenhouseEqn: 'f + sigma*(H/C)^4' }));
    expect(issues).toContainEqual(expect.objectContaining({ kind: 'units-operands', name: 'greenhouse_return' }));
  });
  test('initial C*200 is flagged on H', async () => {
    const issues = await engine.check(energyBalance({ initial: 'C*200' }));
    expect(issues).toContainEqual(expect.objectContaining({ kind: 'units-equation', name: 'h' }));
  });
  test('a model that does not compile rejects with a useful error', async () => {
    await expect(engine.run(energyBalance({ emitted: 'sigma*(' }))).rejects.toThrow(/emitted/);
  });
  test('an equation using an unknown name rejects with an Error', async () => {
    const run = engine.run(energyBalance({ emitted: 'sigmaa*(H/C)^4' }));
    await expect(run).rejects.toBeInstanceOf(Error);
    await expect(run).rejects.toThrow(/^The model could not run: /);
  });
});

describe('every engine failure rejects with an Error', () => {
  const m = energyBalance();
  const failing = (where: 'open' | 'mainModel' | 'check' | 'run' | 'dispose') => async () => {
    if (where === 'open') throw 'open failed'; // not an Error, as a worker may send
    return {
      mainModel: async () => {
        if (where === 'mainModel') throw 'no main model';
        return {
          check: async () => {
            if (where === 'check') throw { message: 'check failed' };
            return [];
          },
          run: async () => {
            if (where === 'run') throw 'run failed';
            return { time: new Float64Array([0]), results: new Map<string, Float64Array>() };
          },
        };
      },
      dispose: async () => {
        if (where === 'dispose') throw 'dispose failed';
      },
    };
  };
  test.each(['open', 'mainModel', 'run', 'dispose'] as const)('run: %s fails', async (where) => {
    const run = createSimlinEngine(failing(where)).run(m);
    await expect(run).rejects.toBeInstanceOf(Error);
    await expect(run).rejects.toThrow(/^The model could not run: /);
  });
  test.each(['open', 'mainModel', 'check', 'dispose'] as const)('check: %s fails', async (where) => {
    const check = createSimlinEngine(failing(where)).check(m);
    await expect(check).rejects.toBeInstanceOf(Error);
    await expect(check).rejects.toThrow(/^The model could not be checked: /);
  });
  test('a model the XMILE writer throws on still rejects, not throws', async () => {
    const broken = { ...m, stocks: null } as unknown as typeof m;
    const engine = createSimlinEngine(failing('run'));
    let run: Promise<unknown> | undefined;
    expect(() => (run = engine.run(broken))).not.toThrow();
    await expect(run).rejects.toBeInstanceOf(Error);
  });
});

test('reservoir runs and conserves water', async () => {
  const r = await engine.run(reservoir());
  const n = r.time.length - 1;
  const days = r.time[n] - r.time[0];
  // inflow 50000/day; outflows to clouds: release 45000/day, pumping 5000/day. Seepage is internal.
  const total = r.series.reservoir[n] + r.series.groundwater[n];
  const start = 6e6 + 8e4;
  expect(total).toBeCloseTo(start + 50000 * days - (45000 + 5000) * days, 3);
  expect(r.series.groundwater[n]).toBeGreaterThan(8e4);
});

test.each(['ice-cover', '2nd box', 'σ'])('a stock named %j: series keyed by normaliseName(name)', async (name) => {
  const m = reservoir();
  m.stocks[0].name = name;
  for (const f of m.flows) f.equation = f.equation.replace(/\breservoir\b/g, normaliseName(name));
  m.parameters.forEach((p) => (p.equation = p.equation.replace(/\breservoir\b/g, normaliseName(name))));
  expect(await engine.check(m)).toEqual([]);
  const r = await engine.run(m);
  expect(Object.keys(r.series).sort()).toEqual(['groundwater', normaliseName(name)].sort());
  expect(r.series[normaliseName(name)][0]).toBe(6e6);
});
