import type { Shape } from '../plans.ts';
import { guide, mottle, outline, type Point } from './marks.ts';
import type { Drawing } from './sheet.ts';

/** What the thin skin of all jets has in common: long joints, few rivets, many small doors. */

export function stroke(d: Drawing, points: readonly Point[], wide: number, style: string): void {
  const g = d.colour;
  g.beginPath();
  points.forEach((p, i) => {
    const [x, y] = d.place(...p);
    if (i === 0) g.moveTo(x, y);
    else g.lineTo(x, y);
  });
  g.lineWidth = Math.max(1, wide * d.scale);
  g.lineJoin = 'round';
  g.strokeStyle = style;
  g.stroke();
}

export const rect = (a0: number, a1: number, b0: number, b1: number): Point[] => [
  [a0, b0],
  [a1, b0],
  [a1, b1],
  [a0, b1],
];

/** An access door with its fasteners. */
export function door(d: Drawing, p: readonly Point[], strength = 0.7): void {
  outline(d, p, strength);
  const middle: Point = [
    p.reduce((s, q) => s + q[0], 0) / p.length,
    p.reduce((s, q) => s + q[1], 0) / p.length,
  ];
  const inside = [...p, p[0]!].map((q): Point => {
    const long = Math.hypot(q[0] - middle[0], q[1] - middle[1]);
    const k = Math.max(0, 1 - 0.035 / long);
    return [middle[0] + (q[0] - middle[0]) * k, middle[1] + (q[1] - middle[1]) * k];
  });
  d.rivets(inside, 0.09);
}

/** Joints around the hull at these stations, seen from above or below. */
export function hoops(d: Drawing, half: number, zs: readonly number[], strength = 0.7): void {
  for (const z of zs)
    d.seam(
      [
        [-half, z],
        [half, z],
      ],
      strength,
    );
}

/** The same seen from the side. */
export function posts(
  d: Drawing,
  y0: number,
  y1: number,
  zs: readonly number[],
  strength = 0.7,
): void {
  for (const z of zs)
    d.seam(
      [
        [z, y0],
        [z, y1],
      ],
      strength,
    );
}

export function lines(
  d: Drawing,
  list: readonly (readonly [number, number, number, number])[],
  strength = 0.7,
): void {
  for (const [a0, b0, a1, b1] of list)
    d.seam(
      [
        [a0, b0],
        [a1, b1],
      ],
      strength,
    );
}

/** Joints, spars and doors of both wings and tailplanes. */
export function wingLines(d: Drawing, shape: Shape, from: number, below: boolean): void {
  const jet = shape.jet!;
  const w = guide(shape.wing);
  const h = guide(shape.tailplane);
  for (const s of [1, -1]) {
    d.seam(w.along(s, from, 0.965, jet.slat), 0.9);
    d.seam(w.along(s, from, 0.965, jet.slat + 0.02), 0.4);
    for (const c of [0.34, 0.55]) d.rivets(w.along(s, from, 0.95, c), 0.08);
    d.seam(w.along(s, from, 0.95, 0.44), 0.45);
    d.rivets(w.along(s, from, 0.95, shape.hinge.flap - 0.03), 0.07);
    for (let i = 0; i < 7; i++) {
      const t = from + 0.07 + i * 0.085;
      d.rivets(w.across(s, t, jet.slat + 0.03, shape.hinge.flap - 0.04), 0.09);
      if (i % 3 === 1) d.seam(w.across(s, t, jet.slat, shape.hinge.flap), 0.5);
    }
    d.seam(w.across(s, 0.965), 0.8);
    for (const [t, c] of below
      ? ([
          [0.4, 0.3],
          [0.52, 0.62],
          [0.62, 0.3],
          [0.7, 0.6],
          [0.82, 0.4],
        ] as const)
      : ([
          [0.42, 0.62],
          [0.6, 0.6],
        ] as const))
      door(d, w.hatch(s, t, t + 0.045, c, c + 0.09), 0.55);
    d.seam(h.along(s, jet.slab.from, 1, 0.12), 0.6);
    d.seam(h.along(s, jet.slab.from, 1, 0.82), 0.45);
    for (const c of [0.35, 0.6]) d.rivets(h.along(s, jet.slab.from, 0.95, c), 0.08);
    d.disc(h.on(s, jet.slab.from + 0.05, 0.5), 0.05, 'rgba(30,32,32,0.35)');
  }
}

/** Joints of a fin with its rudder and the plate at its tip, seen from the side. */
export function finLines(d: Drawing, shape: Shape, tip: number): void {
  const { fin, finBase, hinge } = shape;
  const jet = shape.jet!;
  const up = Math.cos(jet.fins.lean);
  const at = (t: number, c: number): Point => [
    fin.lead(t) + c * fin.chord(t),
    finBase + t * fin.halfSpan * up,
  ];
  const line = (t0: number, c0: number, t1: number, c1: number, strength: number): void => {
    d.seam([at(t0, c0), at(t1, c1)], strength);
  };
  line(0.25, 0.1, tip, 0.1, 0.6);
  line(tip, 0, tip, 1, 0.9);
  line(jet.rudder.from, hinge.rudder, jet.rudder.to, hinge.rudder, 0.8);
  for (const t of [0.35, 0.5, 0.65, 0.8])
    if (t < tip) d.rivets([at(t, 0.12), at(t, hinge.rudder - 0.03)], 0.08);
  for (const c of [0.3, 0.5]) d.rivets([at(0.27, c), at(tip, c)], 0.08);
}

/** The plate at the tip of a fin, or any other share of it, in one colour. */
export function finPart(d: Drawing, shape: Shape, t0: number, t1: number, c0: number, c1: number) {
  const { fin, finBase } = shape;
  const up = Math.cos(shape.jet!.fins.lean);
  const at = (t: number, c: number): Point => [
    fin.lead(t) + c * fin.chord(t),
    finBase + t * fin.halfSpan * up,
  ];
  const n = 8;
  return Array.from({ length: n + 1 }, (_, i) => at(t0 + ((t1 - t0) * i) / n, c0)).concat(
    Array.from({ length: n + 1 }, (_, i) => at(t1 + ((t0 - t1) * i) / n, c1)),
  );
}

/** Roundel of the Netherlands: three sectors around an orange middle. */
export function dutch(
  d: Drawing,
  at: Point,
  radius: number,
  colours: { red: string; white: string; blue: string; orange: string },
  /** −1 where the drawing is seen in a mirror. */
  flip: 1 | -1,
  /** Direction that points up on the roundel, for one lying on a wing with the nose upwards. */
  up: 1 | -1 = 1,
): void {
  const sector = (from: number, colour: string): void => {
    const p: Point[] = [at];
    for (let i = 0; i <= 16; i++) {
      const a = ((from + (i / 16) * 120) * Math.PI) / 180;
      p.push([at[0] + flip * radius * Math.cos(a), at[1] + up * radius * Math.sin(a)]);
    }
    d.fill(p, colour);
  };
  sector(-30, colours.red);
  sector(90, colours.blue);
  sector(210, colours.white);
  d.disc(at, radius * 0.3, colours.orange);
}

/** Rain, hands and leaking oil: soft spots all over an area. */
export function wear(
  d: Drawing,
  count: number,
  from: Point,
  to: Point,
  random: () => number,
  strength = 0.1,
): void {
  mottle(
    d,
    count,
    () => [from[0] + (to[0] - from[0]) * random(), from[1] + (to[1] - from[1]) * random()],
    ['28,28,26', '28,28,26', '220,224,224'],
    [0.12, 0.6],
    [strength * 0.25, strength],
    random,
  );
}
