import type { Plan } from '../surface.ts';
import type { Drawing } from './sheet.ts';

export type Point = [number, number];

/** Places on a wing by share of the span and of the chord, seen from above or below. */
export interface Guide {
  on(side: number, t: number, c: number): Point;
  /** Line along the span at one share of the chord. */
  along(side: number, t0: number, t1: number, c: number): Point[];
  /** Line across the wing at one share of the span. */
  across(side: number, t: number, c0?: number, c1?: number): Point[];
  /** Four corners of a hatch. */
  hatch(side: number, t0: number, t1: number, c0: number, c1: number): Point[];
}

export function guide(plan: Plan): Guide {
  const on = (side: number, t: number, c: number): Point => [
    side * t * plan.halfSpan,
    plan.lead(t) + c * plan.chord(t),
  ];
  const line = (n: number, at: (k: number) => Point): Point[] =>
    Array.from({ length: n + 1 }, (_, i) => at(i / n));
  return {
    on,
    along: (side, t0, t1, c) => line(24, (k) => on(side, t0 + (t1 - t0) * k, c)),
    across: (side, t, c0 = 0, c1 = 1) => line(8, (k) => on(side, t, c0 + (c1 - c0) * k)),
    hatch: (side, t0, t1, c0, c1) => [
      on(side, t0, c0),
      on(side, t1, c0),
      on(side, t1, c1),
      on(side, t0, c1),
    ],
  };
}

const closed = (p: readonly Point[]): Point[] => [...p, p[0]!];

/** Outline of a hatch as a joint in the skin. */
export const outline = (d: Drawing, p: readonly Point[], strength = 1): void =>
  d.seam(closed(p), strength);

/** Concentric rings, the largest first. */
export function rings(d: Drawing, at: Point, list: readonly (readonly [number, string])[]): void {
  for (const [r, c] of list) d.disc(at, r, c);
}

/** White star with five points that touch the edge of its blue disc; `up` is where one of them looks. */
export function star(d: Drawing, at: Point, radius: number, up: Point, blue: string): void {
  d.disc(at, radius, blue);
  const inner = 0.382 * radius;
  d.fill(
    Array.from({ length: 10 }, (_, i): Point => {
      const a = (i * Math.PI) / 5;
      const r = i % 2 === 0 ? radius : inner;
      return [
        at[0] + r * (Math.cos(a) * up[0] - Math.sin(a) * up[1]),
        at[1] + r * (Math.cos(a) * up[1] + Math.sin(a) * up[0]),
      ];
    }),
    '#d6d5ca',
  );
}

/** Black cross with white edges along its arms and a thin black line around them. */
export function cross(d: Drawing, at: Point, size: number, arm: number, edge: number): void {
  const [a, b] = at;
  const box = (w: number, h: number, c: string): void =>
    d.fill(
      [
        [a - w / 2, b - h / 2],
        [a + w / 2, b - h / 2],
        [a + w / 2, b + h / 2],
        [a - w / 2, b + h / 2],
      ],
      c,
    );
  const line = 0.022;
  for (const [wide, c] of [
    [arm + 2 * edge + 2 * line, '#17191a'],
    [arm + 2 * edge, '#d5d3c8'],
    [arm, '#17191a'],
  ] as const) {
    box(size, wide, c);
    box(wide, size, c);
  }
}

/** The late, plain form of the cross: only its four white angles. */
export function openCross(d: Drawing, at: Point, size: number, arm: number, edge: number): void {
  const [a, b] = at;
  for (const u of [1, -1])
    for (const v of [1, -1]) {
      const p = (x: number, y: number): Point => [a + u * x, b + v * y];
      d.fill(
        [
          p(arm / 2, arm / 2),
          p(size / 2, arm / 2),
          p(size / 2, arm / 2 + edge),
          p(arm / 2 + edge, arm / 2 + edge),
          p(arm / 2 + edge, size / 2),
          p(arm / 2, size / 2),
        ],
        '#d5d3c8',
      );
    }
}

/** Soft spots sprayed by hand; `at` picks their places, `tones` are red, green and blue. */
export function mottle(
  d: Drawing,
  count: number,
  at: () => Point,
  tones: readonly string[],
  size: Point,
  strength: Point,
  random: () => number,
): void {
  const g = d.colour;
  for (let i = 0; i < count; i++) {
    const [x, v] = d.place(...at());
    const r = (size[0] + size[1] * random()) * d.scale;
    const s = g.createRadialGradient(x, v, 0, x, v, r);
    const tone = tones[Math.floor(random() * tones.length)]!;
    s.addColorStop(0, `rgba(${tone},${strength[1] * random() + strength[0]})`);
    s.addColorStop(1, `rgba(${tone},0)`);
    g.fillStyle = s;
    g.fillRect(x - r, v - r, r * 2, r * 2);
  }
}

/** Zigzag of straight lines between −1 and 1, for camouflage with sharp corners. */
export const zigzag = (u: number): number => Math.abs((((u % 1) + 1) % 1) - 0.5) * 4 - 1;
