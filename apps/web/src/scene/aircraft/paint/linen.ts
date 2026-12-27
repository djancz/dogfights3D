import { createRng } from '@df3d/shared';
import type { Plan } from '../surface.ts';
import { guide, type Point } from './marks.ts';
import { camouflage, type Drawing } from './sheet.ts';

/** Rib tapes catch the light; the fabric sags a little between the ribs. */
export function ribs(d: Drawing, plan: Plan, step: number, hinge?: number): void {
  const w = guide(plan);
  for (const s of [1, -1]) {
    for (let x = step * 0.55; x < plan.halfSpan * 0.99; x += step) {
      const t = x / plan.halfSpan;
      const [a, z0] = w.on(s, t, 0.035);
      const [, z1] = w.on(s, t, 0.98);
      const [px, py] = d.place(a, z0);
      const [, end] = d.place(a, z1);
      const wide = Math.max(2, 0.052 * d.scale);
      for (const [g, ink] of [
        [d.colour, '231,221,183'],
        [d.relief, '215,215,215'],
      ] as const) {
        const light = g.createLinearGradient(px - wide, py, px + wide, py);
        light.addColorStop(0, `rgba(${ink},0)`);
        light.addColorStop(0.39, `rgba(${ink},0.03)`);
        light.addColorStop(0.48, `rgba(${ink},0.16)`);
        light.addColorStop(0.57, `rgba(${ink},0.085)`);
        light.addColorStop(1, `rgba(${ink},0)`);
        g.fillStyle = light;
        g.fillRect(px - wide, py, 2 * wide, end - py);
      }
    }
    d.seam(w.along(s, 0, 0.98, 0.985), 0.36);
    if (hinge) d.seam(w.along(s, 0.08, 0.95, hinge), 0.4);
  }
}

/** Printed polygons in several colours, as they came from the loom. */
export function lozenges(d: Drawing, from: Point, to: Point, tones: readonly string[]): void {
  const size = 0.21;
  const seed = (i: number, k: number): number => {
    const v = Math.sin(i * 127.1 + k * 311.7) * 43_758.5453;
    return v - Math.floor(v);
  };
  camouflage(
    d,
    from,
    to,
    (a, b) => {
      const [u, v] = [a / size, b / size];
      const [ci, ck] = [Math.floor(u), Math.floor(v)];
      let least = Infinity;
      let tone = tones[0]!;
      for (let i = ci - 1; i <= ci + 1; i++)
        for (let k = ck - 1; k <= ck + 1; k++) {
          // The print repeats itself after a few polygons.
          const [ri, rk] = [((i % 7) + 7) % 7, ((k % 9) + 9) % 9];
          const x = i + 0.5 + (seed(ri, rk) - 0.5) * 0.7 - u;
          const y = k + 0.5 + (seed(ri + 40, rk) - 0.5) * 0.7 - v;
          const away = x * x + y * y;
          if (away >= least) continue;
          least = away;
          tone = tones[(ri * 2 + rk * 3) % tones.length]!;
        }
      return tone;
    },
    0.0125,
  );
}

/** Parallel passes of a partly loaded brush over the Fokker's linen. */
export function streaked(
  d: Drawing,
  from: Point,
  length: number,
  width: number,
  slant: number,
): void {
  const random = createRng(354);
  for (let i = -10; i < length / 0.037 + 10; i++) {
    const x = from[0] + i * 0.037 + random.next() * 0.024;
    const reach = width * (0.25 + 0.79 * random.next());
    const b = from[1] + (width - reach) * random.next();
    const drift = slant * reach;
    const w = 0.024 + random.next() * 0.075;
    const dark = random.next() < 0.63 ? '36,45,19' : '90,91,54';
    d.fill(
      [
        [x, b],
        [x + w, b - 0.02],
        [x + w * 0.58 + drift, b + reach * 0.95],
        [x + drift, b + reach],
        [x + drift - w * 0.17, b + reach * 0.61],
      ],
      `rgba(${dark},${0.17 + random.next() * 0.45})`,
    );
  }
}

/** Long grain and varnish colour in alternate sheets of plywood. */
export function plywood(d: Drawing, from: Point, to: Point, side: boolean): void {
  const random = createRng(717);
  const a = side ? from[0] : from[1];
  const b = side ? to[0] : to[1];
  const across0 = side ? from[1] : from[0];
  const across1 = side ? to[1] : to[0];
  const point = (z: number, x: number): Point => (side ? [z, x] : [x, z]);
  const joints = [a, -2.04, -0.81, 0.15, 1.21, 2.44, 3.54, b];
  const colours = ['#939084', '#a28c68', '#b98951', '#b78951', '#b68a53', '#bd9358', '#b48953'];
  for (let i = 0; i < colours.length; i++) {
    const z0 = joints[i]!;
    const z1 = joints[i + 1]!;
    d.fill(
      [point(z0, across0), point(z1, across0), point(z1, across1), point(z0, across1)],
      colours[i]!,
    );
    if (i > 0) d.seam([point(z0, across0), point(z0, across1)], 0.48);
    for (let k = 0; k < 110; k++) {
      const x = across0 + (across1 - across0) * random.next();
      const long = (z1 - z0) * (0.45 + random.next() * 0.55);
      const start = z0 + (z1 - z0 - long) * random.next();
      const shift = (random.next() - 0.5) * 0.029;
      const tone = random.next() < 0.42 ? '234,189,111' : '87,48,22';
      d.streak(
        point(start, x),
        point(start + long, x + shift),
        0.002 + random.next() * 0.009,
        tone,
        0.36,
      );
    }
  }
}
