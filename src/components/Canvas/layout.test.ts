import { describe, expect, test } from 'vitest';
import { energyBalance } from '../../core/fixtures';
import { findLoops } from '../../core/loops';
import { emptyModel } from '../../core/model';
import {
  bowedArrow, CLOUD_SIZE, DEFAULT_STOCK_SIZE, diagramSize, endRect, flowShape, loopParts, positionOf, rectAt, valveRect, withPosition,
} from './layout';

describe('flowShape', () => {
  // Cloud at (150,250) to a 120×56 stock at (400,250): a level flow left to right.
  const shape = flowShape(rectAt({ x: 150, y: 250 }, CLOUD_SIZE), rectAt({ x: 400, y: 250 }, DEFAULT_STOCK_SIZE));

  test('runs from the source border to the target border', () => {
    expect(shape.start).toEqual({ x: 170, y: 250 });
    expect(shape.tip).toEqual({ x: 340, y: 250 });
  });
  test('puts the valve halfway', () => {
    expect(shape.valve).toEqual({ x: 255, y: 250 });
  });
  test('stops the pipe at the arrowhead base, and the head points at the target', () => {
    expect(shape.end).toEqual({ x: 326, y: 250 });
    expect(shape.head).toBe('340,250 326,260 326,240');
  });
  test('labels a level flow below its valve, a steep one to the right', () => {
    expect(shape.label.anchor).toBe('middle');
    expect(shape.label.y).toBeGreaterThan(shape.valve.y);
    const steep = flowShape(rectAt({ x: 400, y: 450 }, CLOUD_SIZE), rectAt({ x: 400, y: 250 }, DEFAULT_STOCK_SIZE));
    expect(steep.label.anchor).toBe('start');
    expect(steep.label.x).toBeGreaterThan(steep.valve.x);
  });
  test('coincident ends give no head and no NaN', () => {
    const r = rectAt({ x: 10, y: 10 }, CLOUD_SIZE);
    const s = flowShape(r, r);
    expect(s.head).toBe('');
    expect(Number.isNaN(s.valve.x)).toBe(false);
  });
});

test('valveRect is centred on the valve', () => {
  const r = valveRect({ x: 100, y: 50 });
  expect(r.x + r.w / 2).toBe(100);
  expect(r.y + r.h / 2).toBe(50);
});

test('endRect uses the measured stock size, and null for a missing stock', () => {
  const m = energyBalance();
  expect(endRect(m, { kind: 'stock', stockId: 'stock-H' }, { 'stock-H': { w: 200, h: 60 } })).toEqual({
    x: 300, y: 220, w: 200, h: 60,
  });
  expect(endRect(m, { kind: 'stock', stockId: 'nope' }, {})).toBeNull();
});

test('diagramSize has a floor and grows to hold far items', () => {
  expect(diagramSize(emptyModel('x'), {})).toEqual({ w: 1600, h: 1000 });
  const m = energyBalance();
  m.stocks[0].position = { x: 3000, y: 2000 };
  const s = diagramSize(m, {});
  expect(s.w).toBeGreaterThan(3060);
  expect(s.h).toBeGreaterThan(2028);
});

test('loopParts picks the loop members and its consecutive links', () => {
  const m = energyBalance();
  const loop = findLoops(m).find((l) => l.nodeIds.includes('flow-emitted') && l.nodeIds.length === 2);
  const parts = loopParts(loop)!;
  expect(parts.nodes.has('stock-H')).toBe(true);
  expect(parts.nodes.has('param-S')).toBe(false);
  expect(parts.hasLink('stock-H', 'flow-emitted')).toBe(true);
  expect(parts.hasLink('param-sigma', 'flow-emitted')).toBe(false);
  expect(loopParts(undefined)).toBeNull();
});

test('positionOf finds stocks, parameters and cloud ends, not stock ends', () => {
  const m = energyBalance();
  expect(positionOf(m, 'stock-H')).toEqual({ x: 400, y: 250 });
  expect(positionOf(m, 'param-S')).toEqual({ x: 100, y: 100 });
  expect(positionOf(m, 'flow-absorbed:from')).toEqual({ x: 150, y: 250 });
  expect(positionOf(m, 'flow-absorbed:to')).toBeNull();
  expect(positionOf(m, 'nope')).toBeNull();
});

test('bowedArrow bends a level link upward and leaves both borders', () => {
  const stock = rectAt({ x: 400, y: 250 }, DEFAULT_STOCK_SIZE);
  const valve = valveRect({ x: 600, y: 250 });
  const a = bowedArrow(stock, valve);
  expect(a.d.startsWith('M ')).toBe(true);
  expect(a.mid.y).toBeLessThan(250 - 30);
  expect(a.p75.y).toBeLessThan(250);
  // Starts on the stock's top edge, ends on the valve's border.
  expect(a.d).toMatch(/^M [\d.]+ 222 Q/);
  const v = bowedArrow(rectAt({ x: 400, y: 250 }, DEFAULT_STOCK_SIZE), valveRect({ x: 400, y: 450 }));
  expect(v.mid.x).toBeGreaterThan(400);
});

test('withPosition moves one stock, parameter or cloud end and leaves the input alone', () => {
  const m = energyBalance();
  const to = { x: 9, y: 9 };
  expect(positionOf(withPosition(m, 'stock-H', to), 'stock-H')).toEqual(to);
  expect(positionOf(withPosition(m, 'param-S', to), 'param-S')).toEqual(to);
  expect(positionOf(withPosition(m, 'flow-absorbed:from', to), 'flow-absorbed:from')).toEqual(to);
  // A stock end is not a cloud, so it does not move.
  expect(withPosition(m, 'flow-absorbed:to', to).flows[0].to).toEqual({ kind: 'stock', stockId: 'stock-H' });
  expect(positionOf(m, 'stock-H')).toEqual({ x: 400, y: 250 });
});
