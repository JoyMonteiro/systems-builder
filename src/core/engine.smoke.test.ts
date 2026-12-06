import { describe, expect, test } from 'vitest';
import { Project } from '@simlin/engine';
import { energyBalance } from './fixtures';
import type { FlowEnd, SbModel } from './model';
import { normaliseName } from './names';
import { toXmile } from './xmile';

test('engine runs the energy balance to 288 K', async () => {
  const xml = toXmile(energyBalance());
  expect(xml).toContain('<sb:kind>fixed</sb:kind>'); // the engine accepts our vendor elements
  const project = await Project.open(xml);
  const model = await project.mainModel();
  expect(await model.check()).toEqual([]);
  const h = (await model.run()).results.get('h')!;
  expect(h[h.length - 1] / 13.3).toBeCloseTo(287.99, 1);
});

// A one-stock draining model, units consistent, with one item renamed to an awkward name. The other
// items refer to it by normaliseName(name), as the app's equations do.
type Role = 'stock' | 'flow' | 'parameter';

function drain(role: Role, name: string): SbModel {
  const stockName = role === 'stock' ? name : 'level';
  const flowName = role === 'flow' ? name : 'drain';
  const paramName = role === 'parameter' ? name : 'rate';
  const cloud: FlowEnd = { kind: 'cloud', position: { x: 400, y: 100 } };
  return {
    id: 'names',
    title: 'Names',
    stocks: [{ id: 's', name: stockName, units: 'm^3', initial: '100', position: { x: 100, y: 100 } }],
    flows: [
      {
        id: 'f',
        name: flowName,
        units: 'm^3/Year',
        equation: `${normaliseName(paramName)}*${normaliseName(stockName)}`,
        from: { kind: 'stock', stockId: 's' },
        to: cloud,
      },
    ],
    parameters: [{ id: 'p', name: paramName, units: '1/Year', kind: 'fixed', equation: '0.1', position: { x: 250, y: 50 } }],
    links: [],
    sim: { start: 0, stop: 10, dt: 1, timeUnits: 'Year' },
    updatedAt: '2026-12-06T00:00:00.000Z',
  };
}

async function openDrain(role: Role, name: string) {
  return (await Project.open(toXmile(drain(role, name)))).mainModel();
}

const roles: Role[] = ['stock', 'flow', 'parameter'];

describe('the engine finds items under normaliseName(name)', () => {
  // The baseline: a plain name resolves and runs, so the failures below are about the names.
  test.each(roles)('plain name as a %s', async (role) => {
    const model = await openDrain(role, 'outflow_rate');
    expect(await model.check()).toEqual([]);
    expect([...(await model.run()).results.keys()]).toContain('outflow_rate');
  });

  // KNOWN MISMATCH, left for a follow-up. The engine canonicalises a name by trimming it,
  // lowercasing it and turning whitespace into `_`; it keeps hyphens, a leading digit and non-ASCII
  // letters. toXmile writes the raw name in name="…" but normaliseName(name) in equations and in
  // <inflow>/<outflow>, so the engine defines one name and the references ask for another:
  //   "ice-cover" -> engine "ice-cover", references "ice_cover"
  //   "2nd box"   -> engine "2nd_box",   references "_2nd_box"
  //   "σ"         -> engine "σ",         references "_"
  // check() reports unknown_dependency on whichever item holds the reference (the flow's equation, or
  // the stock when the flow is renamed, through <outflow>) and run() refuses to compile.
  const awkward: [name: string, engineName: string][] = [
    ['ice-cover', 'ice-cover'],
    ['2nd box', '2nd_box'],
    ['σ', 'σ'],
  ];
  describe.each(awkward)('%j', (name, engineName) => {
    test.fails.each(roles)('as a %s: runs, with results under normaliseName(name) (MISMATCH)', async (role) => {
      const model = await openDrain(role, name);
      expect(await model.check()).toEqual([]);
      expect([...(await model.run()).results.keys()]).toContain(normaliseName(name));
    });

    test.each(roles)(`as a %s: the engine names it ${JSON.stringify(engineName)} and cannot resolve normaliseName(name)`, async (role) => {
      const model = await openDrain(role, name);
      expect(await model.getVarNames()).toContain(engineName);
      const unresolved = `unknown_dependency -- '${normaliseName(name)}' is not a variable of model 'main'`;
      const issues = await model.check();
      expect(issues).toHaveLength(1);
      expect(issues[0]).toMatchObject({ severity: 'error', variable: role === 'flow' ? 'level' : 'drain' });
      expect(issues[0].message).toContain(unresolved);
    });
  });
});
