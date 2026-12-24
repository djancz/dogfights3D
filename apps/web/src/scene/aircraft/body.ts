import { clamp } from '@df3d/shared';
import * as THREE from 'three';

/** A cross-section of a fuselage: top, bottom and half width at a station z. */
export interface Station {
  z: number;
  top: number;
  bottom: number;
  half: number;
  /** Height of the widest place; the middle when left out. */
  waist?: number;
  /** 2 = ellipse, more = boxier; upper and lower half. */
  roundTop?: number;
  roundBottom?: number;
}

type Row = Required<Station>;

const complete = (s: Station): Row => ({
  waist: (s.top + s.bottom) / 2,
  roundTop: 2,
  roundBottom: 2,
  ...s,
});

/** Catmull-Rom through the stations, so few of them give a smooth body. */
export function stationAt(stations: readonly Station[], z: number): Row {
  const last = stations.length - 1;
  let i = 0;
  while (i < last - 1 && z > stations[i + 1]!.z) i++;
  const [a, b, c, d] = [i - 1, i, i + 1, i + 2].map((k) => complete(stations[clamp(k, 0, last)]!));
  const t = clamp((z - b!.z) / (c!.z - b!.z), 0, 1);
  const out = { ...b! };
  for (const k of ['top', 'bottom', 'half', 'waist', 'roundTop', 'roundBottom'] as const) {
    const slopeB = i === 0 ? c![k] - b![k] : ((c![k] - a![k]) * (c!.z - b!.z)) / (c!.z - a!.z);
    const slopeC = i + 2 > last ? c![k] - b![k] : ((d![k] - b![k]) * (c!.z - b!.z)) / (d!.z - b!.z);
    const t2 = t * t;
    const t3 = t2 * t;
    out[k] =
      (2 * t3 - 3 * t2 + 1) * b![k] +
      (t3 - 2 * t2 + t) * slopeB +
      (-2 * t3 + 3 * t2) * c![k] +
      (t3 - t2) * slopeC;
  }
  out.z = z;
  out.half = Math.max(out.half, 0.004);
  return out;
}

/** Point of a section at an angle: 0 = right, π/2 = top. */
export function sectionPoint(s: Row, angle: number): [number, number] {
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const upper = sin >= 0;
  const n = upper ? s.roundTop : s.roundBottom;
  const height = upper ? s.top - s.waist : s.waist - s.bottom;
  return [
    Math.sign(cos) * Math.abs(cos) ** (2 / n) * s.half,
    s.waist + Math.sign(sin) * Math.abs(sin) ** (2 / n) * height,
  ];
}

/** Closed smooth body through the stations. */
export function loftBody(
  stations: readonly Station[],
  rings: number,
  around: number,
): THREE.BufferGeometry {
  const from = stations[0]!.z;
  const to = stations[stations.length - 1]!.z;
  const position: number[] = [];
  const index: number[] = [];
  for (let r = 0; r <= rings; r++) {
    const s = stationAt(stations, from + ((to - from) * r) / rings);
    for (let i = 0; i < around; i++) {
      const [x, y] = sectionPoint(s, (i / around) * Math.PI * 2);
      position.push(x, y, s.z);
    }
  }
  for (let r = 0; r < rings; r++)
    for (let i = 0; i < around; i++) {
      const a = r * around + i;
      const b = r * around + ((i + 1) % around);
      index.push(a, b, a + around, b, b + around, a + around);
    }
  for (const [r, flip] of [
    [0, false],
    [rings, true],
  ] as const) {
    const s = stationAt(stations, r === 0 ? from : to);
    const centre = position.length / 3;
    position.push(0, s.waist, s.z);
    for (let i = 0; i < around; i++) {
      const a = r * around + i;
      const b = r * around + ((i + 1) % around);
      index.push(...(flip ? [centre, a, b] : [centre, b, a]));
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}
