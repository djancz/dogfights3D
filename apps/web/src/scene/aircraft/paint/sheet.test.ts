import { afterEach, expect, it, vi } from 'vitest';
import { camouflage, Drawing } from './sheet.ts';

/** As much of a canvas as the drawing of a pattern needs; it knows two colours. */
function fakeCanvas() {
  const context = {
    fillStyle: '',
    fillRect: vi.fn(),
    createImageData: (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) }),
    getImageData: () => ({
      data: new Uint8ClampedArray(
        context.fillStyle === 'green' ? [0, 90, 0, 255] : [90, 60, 0, 255],
      ),
    }),
    putImageData: vi.fn<(image: { data: Uint8ClampedArray }, x: number, y: number) => void>(),
  };
  return { width: 0, height: 0, context, getContext: () => context };
}

afterEach(() => vi.unstubAllGlobals());

it('writes a pattern in one go, with one look at each colour', () => {
  const canvas = fakeCanvas();
  vi.stubGlobal('document', { createElement: () => canvas });
  const target = { save() {}, restore() {}, translate() {}, scale() {}, drawImage: vi.fn() };
  const sheet = target as unknown as CanvasRenderingContext2D;
  const d = new Drawing(sheet, sheet, 20, (a, b) => [a * 20, b * 20]);
  // As wide as a heavy bomber: 700 by 600 cells.
  camouflage(d, [0, 0], [56, 48], (x, z) => (x < 28 && z < 24 ? 'green' : 'brown'), 0.08);

  expect([canvas.width, canvas.height]).toEqual([700, 600]);
  expect(canvas.context.fillRect).toHaveBeenCalledTimes(2);
  expect(canvas.context.putImageData).toHaveBeenCalledTimes(1);
  const { data } = canvas.context.putImageData.mock.calls[0]![0];
  const at = (i: number, k: number) => [...data.slice((k * 700 + i) * 4, (k * 700 + i) * 4 + 4)];
  expect(at(0, 0)).toEqual([0, 90, 0, 255]);
  expect(at(349, 299)).toEqual([0, 90, 0, 255]);
  expect(at(350, 299)).toEqual([90, 60, 0, 255]);
  expect(at(349, 300)).toEqual([90, 60, 0, 255]);
  expect(target.drawImage).toHaveBeenCalledWith(canvas, 0, 0);
});
