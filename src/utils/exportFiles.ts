import { toPng } from 'html-to-image';
import type { SbModel } from '../core/model';
import { nameIssues } from '../core/names';

export const EXPORT_NAME_CLASH = 'Two items share a name, or an item has none. Fix the names before exporting.';

/**
 * Why the model can't be exported as XMILE, or null if it can. The file refers to items by name,
 * so a shared or empty name would make links and flows point at the wrong item on import.
 */
export function xmileExportError(m: SbModel): string | null {
  return nameIssues(m).length > 0 ? EXPORT_NAME_CLASH : null;
}

/** Title → a safe file name stem: characters illegal in file names become '_'; empty → 'model'. */
export function safeFilename(title: string): string {
  const s = title.trim().replace(/[/\\:*?"<>|]/g, '_');
  return s === '' ? 'model' : s;
}

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/**
 * Bounding box of the non-white pixels in RGBA data, grown by margin and clipped to the image.
 * Returns null when every pixel is white (or transparent).
 */
export function contentBounds(data: ArrayLike<number>, width: number, height: number, margin: number): Rect | null {
  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      const a = data[i + 3];
      if (a === 0) continue;
      if (data[i] > 250 && data[i + 1] > 250 && data[i + 2] > 250) continue;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
  }
  if (maxX < 0) return null;
  const x0 = Math.max(0, minX - margin);
  const y0 = Math.max(0, minY - margin);
  const x1 = Math.min(width, maxX + 1 + margin);
  const y1 = Math.min(height, maxY + 1 + margin);
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}

export function download(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  // Revoke later: revoking at once can cancel the download in some browsers.
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

/** PNG of the element on white, cropped to its drawn content plus a 40 px margin. */
export async function diagramPng(el: HTMLElement): Promise<Blob> {
  const ratio = window.devicePixelRatio || 1;
  const img = await loadImage(await toPng(el, { backgroundColor: '#ffffff', pixelRatio: ratio }));
  const full = document.createElement('canvas');
  full.width = img.width;
  full.height = img.height;
  const fctx = full.getContext('2d');
  if (!fctx) throw new Error('No 2D canvas');
  fctx.drawImage(img, 0, 0);
  const box = contentBounds(
    fctx.getImageData(0, 0, img.width, img.height).data,
    img.width,
    img.height,
    Math.round(40 * ratio),
  ) ?? {
    x: 0,
    y: 0,
    w: img.width,
    h: img.height,
  };
  const out = document.createElement('canvas');
  out.width = box.w;
  out.height = box.h;
  const octx = out.getContext('2d');
  if (!octx) throw new Error('No 2D canvas');
  octx.fillStyle = '#ffffff';
  octx.fillRect(0, 0, box.w, box.h);
  octx.drawImage(full, box.x, box.y, box.w, box.h, 0, 0, box.w, box.h);
  return new Promise((resolve, reject) =>
    out.toBlob((b) => (b ? resolve(b) : reject(new Error('PNG failed'))), 'image/png'),
  );
}
