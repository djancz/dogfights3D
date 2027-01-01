import type { AircraftId } from '@df3d/aircraft';
import { createRng } from '@df3d/shared';
import { stationAt } from '../body.ts';
import { SHAPES } from '../shapes.ts';
import { door, finLines, finPart, hoops, posts, rect, wear, wingLines } from './jet-lines.ts';
import type { Point } from './marks.ts';
import { camouflage, type Drawing, type Extent, type Painter, type View } from './sheet.ts';

export interface JetCoat {
  id: AircraftId;
  seed: number;
  /** Half of the span and both ends of what is drawn, with some room around. */
  half: number;
  front: number;
  back: number;
  /** Highest point of the fins. */
  top: number;
  /** Colour from above, from below and from the side: across or up, and along. */
  upper(x: number, z: number): string;
  lower(x: number, z: number): string;
  side(z: number, y: number): string;
  /** Where the radome ends, and its colour above and below. */
  radome: { to: number; colours: readonly [string, string] };
  /** Joints around the hull. */
  frames: readonly number[];
  /** Doors: x or y from and to, z from and to. */
  above: readonly (readonly [number, number, number, number])[];
  below: readonly (readonly [number, number, number, number])[];
  beside: readonly (readonly [number, number, number, number])[];
  /** Bare metal around the engines from this z on, and half of its width. */
  metal?: { from: number; half: number };
  /** Middle of each engine, for the soot behind it. */
  engines: readonly number[];
  /** Matt field ahead of the windscreen and the dark deck below the hood: z from and to. */
  hood: readonly [number, number];
  /** Another colour at the tips of the fins from this share on. */
  finTip?: readonly [number, string];
  marks(view: View, d: Drawing): void;
}

const METAL = '#7a756d';

/** What the jets that came later have in common; each adds its colours, doors and marks. */
export function jetCoat(o: JetCoat): { extent: Extent; painter: Painter } {
  const shape = SHAPES[o.id];
  const jet = shape.jet!;
  const long = o.back - o.front;
  const size = Math.max(long, 2 * o.half);
  const extent: Extent = {
    width: size,
    length: size,
    front: o.front,
    top: o.top,
    height: o.top + 2,
  };
  const rng = createRng(o.seed);
  const random = (): number => rng.next();
  const inner = jet.flapFrom + 0.02;

  const plan = (d: Drawing, under: boolean): void => {
    camouflage(d, [-o.half, o.front], [o.half, o.back], under ? o.lower : o.upper);
    d.fill(rect(-1, 1, o.front, o.radome.to), o.radome.colours[under ? 1 : 0]);
    wear(d, 300, [-o.half * 0.9, o.front + 2], [o.half * 0.9, o.back - 1], random, 0.11);
    wingLines(d, shape, inner, under);
    for (const z of o.frames) {
      const half = z < o.hood[1] + 1 ? 0.75 : jet.fins.x > 0 ? jet.fins.x : 0.9;
      hoops(d, half, [z], 0.6);
    }
    for (const s of [1, -1]) {
      for (const [x0, x1, z0, z1] of under ? o.below : o.above)
        door(d, rect(s * x0, s * x1, z0, z1), 0.8);
      for (const x of o.engines) {
        if (x === 0 && s < 0) continue;
        const { from } = jet.nozzle;
        d.streak([s * x, from - 1.4], [s * x, from + 0.1], 0.5, '30,27,24', 0.75);
        if (under) d.streak([s * x, from - 5.5], [s * x, from - 1.5], 0.3, '34,28,20', 0.6);
      }
      if (o.metal)
        d.fill(rect(s * 0.02, s * o.metal.half, o.metal.from, jet.nozzle.from + 0.1), METAL);
    }
    if (!under) {
      const [a, b] = o.hood;
      d.fill(rect(-0.5, 0.5, a + 0.1, b), '#282c2d');
      d.fill(
        [
          [-0.28, a],
          [0.28, a],
          [0.15, a - 0.75],
          [-0.15, a - 0.75],
        ],
        'rgba(48,54,58,0.75)',
      );
    }
  };

  const beside = (d: Drawing): void => {
    camouflage(d, [o.front, -1.9], [o.back, o.top], o.side);
    d.fill(rect(o.front, o.radome.to, -1.2, 1.2), o.radome.colours[0]);
    wear(d, 220, [o.front + 2, -1], [o.back - 1, 1.2], random, 0.11);
    for (const z of o.frames) {
      const s = stationAt(shape.fuselage, z);
      posts(d, s.bottom - 0.5, s.top + 0.1, [z], 0.6);
    }
    for (const [y0, y1, z0, z1] of o.beside) door(d, rect(z0, z1, y0, y1));
    finLines(d, shape, o.finTip?.[0] ?? 0.94);
    if (o.finTip) d.fill(finPart(d, shape, o.finTip[0], 1.02, -0.02, 1.02), o.finTip[1]);
    const { from } = jet.nozzle;
    if (o.metal) d.fill(rect(o.metal.from, from + 0.1, -0.9, 0.42), METAL);
    d.streak([from - 1.3, -0.1], [from + 0.1, -0.1], 0.45, '28,25,22', 0.7);
    d.chips([o.hood[0] + 1, 0.4], [1.2, 0.1], 50, random);
  };

  const painter: Painter = (view, d) => {
    if (view === 'above' || view === 'below') plan(d, view === 'below');
    else beside(d);
    o.marks(view, d);
  };
  return { extent, painter };
}

/** Letters or numbers with an edge of another colour. */
export function edged(d: Drawing, s: string, at: Point, high: number, fill: string, edge: string) {
  for (const [dx, dy] of [
    [-0.02, 0],
    [0.02, 0],
    [0, 0.02],
    [0, -0.02],
  ] as const)
    d.text(s, [at[0] + dx, at[1] + dy], high, edge, 0.8);
  d.text(s, at, high, fill, 0.8);
}

/** Disc of three equal sectors; the first one looks along `front`, the second follows clockwise or back. */
export function sectors(
  d: Drawing,
  at: Point,
  radius: number,
  colours: readonly [string, string, string],
  front: Point,
  turn: 1 | -1,
): void {
  const first = Math.atan2(front[1], front[0]);
  colours.forEach((colour, k) => {
    const p: Point[] = [at];
    for (let i = 0; i <= 16; i++) {
      const a = first + turn * ((k - 0.5 + i / 16) * 2 * Math.PI) * (1 / 3);
      p.push([at[0] + radius * Math.cos(a), at[1] + radius * Math.sin(a)]);
    }
    d.fill(p, colour);
  });
}

/** The American star with its bars in one quiet colour. */
export function quietStar(d: Drawing, at: Point, radius: number, up: Point, tone: string): void {
  const across: Point = [up[1], -up[0]];
  const on = (a: number, b: number): Point => [
    at[0] + radius * (a * across[0] + b * up[0]),
    at[1] + radius * (a * across[1] + b * up[1]),
  ];
  for (const s of [1, -1])
    d.fill([on(s * 0.8, 0.28), on(s * 1.95, 0.28), on(s * 1.95, -0.22), on(s * 0.8, -0.22)], tone);
  d.disc(at, radius, tone);
  const star = Array.from({ length: 10 }, (_, i) => {
    const a = (i * Math.PI) / 5;
    const r = i % 2 === 0 ? 0.94 : 0.36;
    return on(r * Math.sin(a), r * Math.cos(a));
  });
  d.fill(star, '#a4adb1');
}
