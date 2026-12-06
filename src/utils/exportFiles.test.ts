import { describe, expect, it } from 'vitest';
import { energyBalance } from '../core/fixtures';
import { contentBounds, EXPORT_NAME_CLASH, safeFilename, xmileExportError } from './exportFiles';

describe('safeFilename', () => {
  it('replaces illegal characters', () => {
    expect(safeFilename('a/b\\c:d*e?f"g<h>i|j')).toBe('a_b_c_d_e_f_g_h_i_j');
  });
  it('keeps ordinary titles', () => expect(safeFilename('Energy balance')).toBe('Energy balance'));
  it('empty → model', () => {
    expect(safeFilename('')).toBe('model');
    expect(safeFilename('   ')).toBe('model');
  });
});

function image(w: number, h: number, dark: [number, number][]): Uint8ClampedArray {
  const d = new Uint8ClampedArray(w * h * 4).fill(255);
  for (const [x, y] of dark) d.set([0, 0, 0, 255], (y * w + x) * 4);
  return d;
}

describe('contentBounds', () => {
  it('returns null for an all-white image', () => expect(contentBounds(image(5, 5, []), 5, 5, 2)).toBeNull());
  it('boxes dark pixels plus margin', () => {
    expect(
      contentBounds(
        image(20, 20, [
          [5, 6],
          [9, 8],
        ]),
        20,
        20,
        2,
      ),
    ).toEqual({ x: 3, y: 4, w: 9, h: 7 });
  });
  it('clips the margin to the image', () => {
    expect(
      contentBounds(
        image(10, 10, [
          [0, 0],
          [9, 9],
        ]),
        10,
        10,
        5,
      ),
    ).toEqual({ x: 0, y: 0, w: 10, h: 10 });
  });
});

describe('xmileExportError', () => {
  it('allows a model with distinct names', () => expect(xmileExportError(energyBalance())).toBeNull());
  it('refuses two items that share a name', () => {
    const m = energyBalance();
    m.parameters[0].name = 'h'; // the stock is H
    expect(xmileExportError(m)).toBe(EXPORT_NAME_CLASH);
  });
  it('refuses an item with no name', () => {
    const m = energyBalance();
    m.flows[0].name = '  ';
    expect(xmileExportError(m)).toBe(EXPORT_NAME_CLASH);
  });
  it('says what to do', () =>
    expect(EXPORT_NAME_CLASH).toBe('Two items share a name, or an item has none. Fix the names before exporting.'));
});
