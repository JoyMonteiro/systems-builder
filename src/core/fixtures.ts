import type { FlowEnd, Link, Parameter, Polarity, SbModel } from './model';

const cloud = (x: number, y: number): FlowEnd => ({ kind: 'cloud', position: { x, y } });
const stock = (name: string): FlowEnd => ({ kind: 'stock', stockId: `stock-${name}` });

function fixed(name: string, value: number | string, units: string, x: number, y: number): Parameter {
  return { id: `param-${name}`, name, units, kind: 'fixed', equation: String(value), position: { x, y } };
}

function link(fromId: string, toId: string, polarity: Polarity): Link {
  const strip = (id: string) => id.replace(/^(stock|flow|param)-/, '');
  return { id: `link-${strip(fromId)}-${strip(toId)}`, fromId, toId, polarity };
}

export function energyBalance(
  opts: { greenhouse?: number; dt?: number; emitted?: string; greenhouseEqn?: string; initial?: string } = {},
): SbModel {
  const flux = 'W/m^2';
  return {
    id: 'fixture-energy-balance',
    title: 'Energy balance',
    stocks: [{ id: 'stock-H', name: 'H', units: 'W*Year/m^2', initial: opts.initial ?? 'C*T0', position: { x: 400, y: 250 } }],
    flows: [
      { id: 'flow-absorbed', name: 'absorbed', units: flux, equation: 'S/4*(1-albedo)', from: cloud(150, 250), to: stock('H') },
      { id: 'flow-emitted', name: 'emitted', units: flux, equation: opts.emitted ?? 'sigma*(H/C)^4', from: stock('H'), to: cloud(650, 250) },
      {
        id: 'flow-greenhouse_return',
        name: 'greenhouse_return',
        units: flux,
        equation: opts.greenhouseEqn ?? 'f*sigma*(H/C)^4',
        from: cloud(400, 450),
        to: stock('H'),
      },
    ],
    parameters: [
      fixed('S', 1361, flux, 100, 100),
      fixed('albedo', 0.3, 'dimensionless', 200, 100),
      fixed('sigma', 5.67e-8, 'W/(m^2*K^4)', 550, 100),
      fixed('C', 13.3, 'W*Year/(m^2*K)', 650, 100),
      fixed('f', opts.greenhouse ?? 0.39, 'dimensionless', 250, 450),
      fixed('T0', 200, 'K', 400, 100),
    ],
    links: [
      link('param-S', 'flow-absorbed', 'same'),
      link('param-albedo', 'flow-absorbed', 'opposite'),
      link('param-sigma', 'flow-emitted', 'same'),
      link('stock-H', 'flow-emitted', 'same'),
      link('param-C', 'flow-emitted', 'opposite'),
      link('param-f', 'flow-greenhouse_return', 'same'),
      link('param-sigma', 'flow-greenhouse_return', 'same'),
      link('stock-H', 'flow-greenhouse_return', 'same'),
      link('param-C', 'flow-greenhouse_return', 'opposite'),
    ],
    sim: { start: 0, stop: 30, dt: opts.dt ?? 0.0833333, timeUnits: 'Year' },
    updatedAt: '2026-12-05T00:00:00.000Z',
  };
}

export function reservoir(): SbModel {
  const rate = 'm^3/Day';
  return {
    id: 'fixture-reservoir',
    title: 'Reservoir',
    stocks: [
      { id: 'stock-reservoir', name: 'reservoir', units: 'm^3', initial: '6e6', position: { x: 350, y: 200 } },
      { id: 'stock-groundwater', name: 'groundwater', units: 'm^3', initial: '8e4', position: { x: 350, y: 450 } },
    ],
    flows: [
      { id: 'flow-river', name: 'river', units: rate, equation: 'river_rate', from: cloud(100, 200), to: stock('reservoir') },
      { id: 'flow-release', name: 'release', units: rate, equation: 'release_rate', from: stock('reservoir'), to: cloud(600, 200) },
      {
        id: 'flow-seepage',
        name: 'seepage',
        units: rate,
        equation: 'seepage_fraction*reservoir',
        from: stock('reservoir'),
        to: stock('groundwater'),
      },
      { id: 'flow-pumping', name: 'pumping', units: rate, equation: 'pumping_rate', from: stock('groundwater'), to: cloud(600, 450) },
    ],
    parameters: [
      fixed('river_rate', 50000, rate, 100, 80),
      fixed('release_rate', 45000, rate, 600, 80),
      fixed('seepage_fraction', 0.001, '1/Day', 150, 330),
      fixed('pumping_rate', 5000, rate, 600, 560),
    ],
    links: [
      link('param-river_rate', 'flow-river', 'same'),
      link('param-release_rate', 'flow-release', 'same'),
      link('param-seepage_fraction', 'flow-seepage', 'same'),
      link('stock-reservoir', 'flow-seepage', 'same'),
      link('param-pumping_rate', 'flow-pumping', 'same'),
    ],
    sim: { start: 0, stop: 365, dt: 1, timeUnits: 'Day' },
    updatedAt: '2026-12-05T00:00:00.000Z',
  };
}
