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

/** Oval opening in the upper decking. */
export interface Opening {
  front: number;
  back: number;
  /** Angle from the top of the section to the widest part of the opening. */
  angle: number;
}

function openingAngle(o: Opening, z: number): number {
  const t = (2 * (z - o.front)) / (o.back - o.front) - 1;
  return o.angle * Math.sqrt(Math.max(0, 1 - t * t));
}

export function coaming(stations: readonly Station[], o: Opening, z: number, side: number) {
  const [x, y] = sectionPoint(stationAt(stations, z), Math.PI / 2 - side * openingAngle(o, z));
  return { x, y, z };
}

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

/** Smooth body through the stations, with an optional opening in the decking. */
export function loftBody(
  stations: readonly Station[],
  rings: number,
  around: number,
  opening?: Opening,
): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  // Open cockpits have no canopy stations; scenery can still ask for a canopy mesh.
  if (stations.length === 0) {
    g.setAttribute('position', new THREE.Float32BufferAttribute([], 3));
    g.setIndex([]);
    g.computeVertexNormals();
    return g;
  }
  const from = stations[0]!.z;
  const to = stations[stations.length - 1]!.z;
  const position: number[] = [];
  const index: number[] = [];
  const rows = Array.from({ length: rings + 1 }, (_, r) => from + ((to - from) * r) / rings);
  if (opening) {
    // Sample the rim evenly around its oval, with an exact vertex at each end.
    for (let i = 0; i <= 20; i++)
      rows.push(
        opening.front + ((opening.back - opening.front) * (1 - Math.cos((i / 20) * Math.PI))) / 2,
      );
    rows.sort((a, b) => a - b);
  }
  const zs = rows.filter((z, i) => i === 0 || z - rows[i - 1]! > 1e-6);
  const n = around + Number(!!opening);
  for (const z of zs) {
    const s = stationAt(stations, z);
    const hole = opening ? openingAngle(opening, z) : 0;
    const start = opening ? Math.PI / 2 + hole : 0;
    for (let i = 0; i < n; i++) {
      const [x, y] = sectionPoint(s, start + (i / around) * (Math.PI * 2 - 2 * hole));
      position.push(x, y, s.z);
    }
  }
  for (let r = 0; r < zs.length - 1; r++)
    for (let i = 0; i < around; i++) {
      const a = r * n + i;
      const b = r * n + ((i + 1) % n);
      index.push(a, b, a + n, b, b + n, a + n);
    }
  for (const [r, flip] of [
    [0, false],
    [zs.length - 1, true],
  ] as const) {
    const s = stationAt(stations, r === 0 ? from : to);
    const centre = position.length / 3;
    position.push(0, s.waist, s.z);
    for (let i = 0; i < around; i++) {
      const a = r * n + i;
      const b = r * n + ((i + 1) % n);
      index.push(...(flip ? [centre, a, b] : [centre, b, a]));
    }
  }
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}
