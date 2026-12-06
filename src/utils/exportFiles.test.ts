import { describe, expect, it } from 'vitest';
import { contentBounds, safeFilename } from './exportFiles';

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
