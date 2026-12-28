import type { AircraftId } from '@df3d/aircraft';
import { createRng } from '@df3d/shared';
import { stationAt } from '../body.ts';
import { SHAPES } from '../shapes.ts';
import { guide, outline, type Point } from './marks.ts';
import { camouflage, type Drawing, type Extent, type Painter, type View } from './sheet.ts';

/** What tells the livery of one type from another; joints, rivets and wear come out of its shape. */
export interface Scheme {
  id: AircraftId;
  /** Ends of the sheet along the hull, its highest point and its height. */
  front: number;
  back: number;
  top: number;
  height: number;
  /** Colour from above at a place, and on the sides at a station and a height. */
  upper(x: number, z: number): string;
  lower: string;
  side(z: number, y: number, right: boolean): string;
  /** Share of the height of the hull below which its sides have the lower colour; −1 = nowhere. */
  border(z: number): number;
  /** Markings, letters and stripes on top of all that. */
  marks(view: View, d: Drawing): void;
  /** Joints around the hull at these stations, and along the wings at these shares of the chord. */
  frames: readonly number[];
  spars: readonly number[];
  /** Fabric behind this station: stringers instead of rivets. */
  fabricFrom?: number;
  /** Soot of the exhausts: from here to there along the sides, null = none. */
  soot: { from: Point; to: Point } | null;
  /** Where the legs fold into the wing: shares of the span and of the chord, and the wheel (m). */
  wells?: { from: number; to: number; chord: number; wheel: number };
}

/** Bands of two colours that run across wings and hull alike. */
export const bands = (x: number, z: number, phase: number): boolean =>
  Math.sin(z * 1.02 + x * 0.52 + phase + 1.15 * Math.sin(x * 0.61 + 0.4)) +
    0.62 * Math.sin(x * 0.93 - z * 0.42 + 2.2 + phase) >
  0.05;

/** Paints a whole aircraft of metal, or of metal and fabric, from its scheme. */
export function servicePaint(s: Scheme): { extent: Extent; painter: Painter } {
  const shape = SHAPES[s.id];
  const { wing, tailplane, fuselage, hinge, aileron, flapTo, fin, finBase } = shape;
  const extent: Extent = {
    width: Math.max(wing.halfSpan * 2 + 0.3, s.back - s.front),
    length: s.back - s.front,
    front: s.front,
    top: s.top,
    height: s.height,
  };
  // Giants are drawn with a broader brush, or it would take half a minute.
  const grain = Math.max(0.025, extent.width / 700);
  // Rivets farther apart than on a fighter, too.
  const loose = Math.max(1, extent.width / 16);
  const w = guide(wing);
  const h = guide(tailplane);
  const half = extent.width / 2;
  const first = fuselage[0]!.z;
  const last = fuselage.at(-1)!.z;
  const hullAt = (z: number) => stationAt(fuselage, Math.min(last, Math.max(first, z)));

  const surfaces = (d: Drawing, below: boolean, random: () => number): void => {
    for (const side of [1, -1]) {
      for (const c of s.spars) {
        d.seam(w.along(side, 0.1, 0.97, c), 0.6);
        d.rivets(w.along(side, 0.1, 0.97, c + 0.014), 0.07 * loose);
      }
      for (let i = 2; i < 18; i++) {
        d.rivets(w.across(side, i / 18.5, 0.03, 0.74), 0.06 * loose);
        if (i % 4 === 0) d.seam(w.across(side, i / 18.5, 0.1, 0.76), 0.6);
      }
      // Gaps in front of the flaps and ailerons.
      d.seam(w.along(side, 0.12, flapTo, hinge.flap), 1.1);
      d.seam(w.along(side, aileron.from, aileron.to, hinge.aileron), 1.1);
      d.seam(w.across(side, aileron.from, hinge.aileron, 1), 1.1);
      d.seam(h.along(side, 0.06, 0.94, hinge.elevator), 1);
      for (let i = 1; i < 6; i++)
        d.rivets(h.across(side, i * 0.16, 0.05, hinge.elevator), 0.06 * loose);
      if (below && s.wells) {
        const { from, to, chord, wheel } = s.wells;
        outline(
          d,
          w.hatch(side, Math.min(from, to), Math.max(from, to), chord - 0.05, chord + 0.05),
        );
        d.disc(w.on(side, from, chord), wheel, '#4d5249');
        d.disc(w.on(side, from, chord), wheel * 0.9, '#252623');
      }
      if (!below) {
        // Boots at the root, and stones and flies along the leading edge.
        d.chips(w.on(side, 0.13, 0.45), [0.3, 0.6], 60, random);
        d.chips(w.on(side, 0.45, 0.015), [wing.halfSpan * 0.4, 0.04], 90, random);
      }
    }
  };

  const painter: Painter = (view, d) => {
    const rng = createRng(s.id.length * 101 + s.id.charCodeAt(0));
    const random = (): number => rng.next();
    if (view === 'above' || view === 'below') {
      const below = view === 'below';
      camouflage(
        d,
        [-half, s.front],
        [half, s.back],
        (x, z) => (below ? s.lower : s.upper(x, z)),
        grain,
      );
      surfaces(d, below, random);
      for (const z of s.frames) {
        const { half: wide } = hullAt(z);
        d.seam([
          [-wide, z],
          [wide, z],
        ]);
      }
      if (below) d.streak([0, first + 0.8], [0.04, last * 0.6], 0.28, '32,26,17', 0.8);
      s.marks(view, d);
      return;
    }
    const right = view === 'right';
    camouflage(
      d,
      [s.front, s.top - s.height],
      [s.back, s.top],
      (z, y) => {
        const hull = hullAt(z);
        const edge = hull.bottom + s.border(z) * (hull.top - hull.bottom);
        return y < edge ? s.lower : s.side(z, y, right);
      },
      grain,
    );
    for (const z of s.frames) {
      const { top, bottom } = hullAt(z);
      d.seam([
        [z, bottom],
        [z, top],
      ]);
      if (s.fabricFrom === undefined || z < s.fabricFrom)
        d.rivets([
          [z + 0.03, bottom],
          [z + 0.03, top],
        ]);
    }
    for (const share of [0.22, 0.42, 0.62, 0.8]) {
      const line = Array.from({ length: 25 }, (_, i): Point => {
        const z = first + 0.4 + ((last - first - 0.8) * i) / 24;
        const { top, bottom } = hullAt(z);
        return [z, bottom + share * (top - bottom)];
      });
      const from = s.fabricFrom ?? Infinity;
      d.rivets(
        line.filter(([z]) => z < from),
        0.07,
      );
      d.seam(
        line.filter(([z]) => z >= from),
        0.45,
      );
    }
    // The rudder hangs behind its post.
    d.seam(
      Array.from({ length: 13 }, (_, i): Point => {
        const t = i / 12;
        return [fin.lead(t) + hinge.rudder * fin.chord(t), finBase + t * fin.halfSpan];
      }),
      1.1,
    );
    if (s.soot) {
      d.streak(s.soot.from, s.soot.to, 0.17, '18,16,15', 1);
      const [z, y] = s.soot.from;
      d.streak([z + 0.4, y], [z + 1.6, y - 0.02], 0.09, '120,104,84', 0.35);
    }
    s.marks(view, d);
  };
  return { extent, painter };
}

/** Colours the rudder, or the whole fin, in upright or level stripes: shares of its own size. */
export function finStripes(
  d: Drawing,
  id: AircraftId,
  /** Shares of the chord. */
  from: number,
  to: number,
  colour: string,
  t0 = 0,
  t1 = 1,
): void {
  const { fin, finBase } = SHAPES[id];
  const line = (c: number): Point[] =>
    Array.from({ length: 25 }, (_, i) => {
      const t = t0 + ((t1 - t0) * i) / 24;
      return [fin.lead(t) + c * fin.chord(t), finBase + t * fin.halfSpan];
    });
  d.fill([...line(from), ...line(to).reverse()], colour);
}
