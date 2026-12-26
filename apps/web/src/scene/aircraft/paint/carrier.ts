import { stationAt } from '../body.ts';
import { SHAPES } from '../shapes.ts';
import { guide, outline, star, type Point } from './marks.ts';
import { camouflage, type Drawing, type Extent, type Painter } from './sheet.ts';
import { BELLY, BLUE_GREY, DISC, FADED } from './wildcat.ts';

const RED = '#a22c28';
const COWL = '#24292b';
const GREEN = '#414d39';
const FADED_GREEN = '#4c5744';
const GREY_GREEN = '#a2a28f';

function carrierPaint(
  id: 'd3a1' | 'b5n2' | 'tbf1',
  front: number,
  back: number,
  starAt: Point,
  fold: number | null,
): { extent: Extent; painter: Painter } {
  const shape = SHAPES[id];
  const extent = {
    width: shape.wing.halfSpan * 2 + 0.2,
    length: back - front,
    front,
    top: 2.5,
    height: 5.2,
  };
  const japanese = id !== 'tbf1';
  const base = japanese ? GREEN : BLUE_GREY;
  const faded = japanese ? FADED_GREEN : FADED;
  const belly = japanese ? GREY_GREEN : BELLY;
  const weathered = (a: number, b: number): string =>
    Math.sin(a * 2.1 + Math.cos(b * 2.6)) + Math.sin(b * 4.4 - a * 2.7) > 0.38 ? faded : base;
  const mark = (d: Drawing, at: Point, radius: number, up: Point): void => {
    if (japanese) d.disc(at, radius, RED);
    else star(d, at, radius, up, DISC);
  };
  const w = guide(shape.wing);
  const h = guide(shape.tailplane);

  const painter: Painter = (view, d) => {
    if (view === 'left' || view === 'right') {
      camouflage(d, [front, -2.7], [back, 2.5], (z, y) => {
        if (japanese && z < shape.cowl!.back) return COWL;
        const hull = stationAt(shape.fuselage, z);
        const edge = hull.bottom + (hull.top - hull.bottom) * (japanese ? 0.49 : 0.32);
        return y < edge ? belly : weathered(z, y);
      });
      for (const { z, top, bottom } of shape.fuselage.slice(1, -1)) {
        const seam: Point[] = [
          [z, bottom],
          [z, top],
        ];
        d.seam(seam, 0.65);
        d.rivets(seam);
      }
      d.streak([shape.cowl!.back, -0.38], [1.25, -0.46], 0.21, '28,26,22', 0.7);
      mark(d, starAt, japanese ? 0.39 : 0.56, [0, 1]);
      return;
    }
    const below = view === 'below';
    camouflage(d, [-extent.width / 2, front], [extent.width / 2, back], (x, z) => {
      if (japanese && z < shape.cowl!.back && Math.abs(x) < shape.cowl!.radius) return COWL;
      return below ? belly : weathered(x, z);
    });
    for (const side of [-1, 1]) {
      for (const c of [0.2, 0.46, 0.71]) {
        d.seam(w.along(side, 0.08, 0.96, c), 0.55);
        d.rivets(w.along(side, 0.08, 0.96, c + 0.012), 0.074);
      }
      for (let i = 2; i < 13; i++) d.rivets(w.across(side, i / 14, 0.04, 0.73), 0.083);
      if (fold !== null) d.seam(w.across(side, fold), 1.55);
      outline(d, w.hatch(side, 0.12, 0.21, 0.23, 0.61), 0.8);
      d.seam(h.along(side, 0.06, 0.93, 0.55), 0.7);
      if (below && !shape.leg.spat) {
        const { pivot } = shape.leg;
        d.seam(
          [
            [side * 0.65, pivot.z - 0.22],
            [side * pivot.x, pivot.z - 0.22],
          ],
          1.25,
        );
        d.disc([side * 0.86, pivot.z], 0.34, '#545854');
      }
      mark(d, w.on(side, 0.75, 0.46), japanese ? 0.59 : 0.76, [0, -1]);
    }
    if (below && id === 'tbf1') {
      outline(
        d,
        [
          [-0.45, -1.78],
          [0.45, -1.78],
          [0.45, 2.25],
          [-0.45, 2.25],
        ],
        1.5,
      );
      d.seam(
        [
          [0, -1.78],
          [0, 2.25],
        ],
        1.4,
      );
    }
  };
  return { extent, painter };
}

// Shokaku in the Solomons. A field coat of dark green over grey-green.
export const VAL_PAINT = carrierPaint('d3a1', -3.25, 7.25, [3.38, 0.13], null);
export const KATE_PAINT = carrierPaint('b5n2', -3.25, 7.35, [3.73, 0.12], 0.43);
// The Navy's two colours and plain star after Coral Sea.
export const AVENGER_PAINT = carrierPaint('tbf1', -3.67, 9.02, [4.67, 0.01], 0.39);
