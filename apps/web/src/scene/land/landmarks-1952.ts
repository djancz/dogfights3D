import { toWorld, type Land } from '@df3d/world';
import * as THREE from 'three';
import { beam, box, paint, type Part } from './parts.ts';

const v = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z);

const RUST = 0x5c5046;
const STONE = 0x8d877b;
const CONCRETE = 0x9b978c;

/** Height (m) of the rails over the water, of the trusses, and half of the width between them. */
const DECK = 13;
const HIGH = 14;
const HALF = 3.4;

/** One span between two piers, its beginning at the origin, running along +x. */
function truss(long: number): Part[] {
  const parts = [box(long, 0.8, HALF * 2, long / 2, DECK, 0, RUST)];
  const n = 8;
  // The upper beams rise towards the middle.
  const top = (i: number): number =>
    DECK + (i === 0 || i === n ? 0.4 : HIGH * (0.72 + 0.28 * Math.sin((i / n) * Math.PI)));
  for (const z of [HALF, -HALF])
    for (let i = 0; i < n; i++) {
      const x0 = (i / n) * long;
      const x1 = ((i + 1) / n) * long;
      parts.push(beam(v(x0, top(i), z), v(x1, top(i + 1), z), 0.38, RUST));
      if (i > 0) parts.push(beam(v(x0, DECK, z), v(x0, top(i), z), 0.24, RUST));
      if (i > 0 && i < n - 1)
        parts.push(
          i < n / 2
            ? beam(v(x0, top(i), z), v(x1, DECK, z), 0.2, RUST)
            : beam(v(x0, DECK, z), v(x1, top(i + 1), z), 0.2, RUST),
        );
    }
  for (let i = 1; i < n; i++)
    parts.push(beam(v((i / n) * long, top(i), HALF), v((i / n) * long, top(i), -HALF), 0.2, RUST));
  return parts;
}

/** A bridge of equal spans over the river; those after `stands` were bombed and lie in the water. */
function bridge(long: number, spans: number, stands: number): Part[] {
  const each = long / spans;
  const parts: Part[] = [];
  for (let i = 0; i <= spans; i++)
    parts.push(box(4.6, DECK + 8, 11, i * each, (DECK - 9) / 2, 0, STONE));
  for (let i = 0; i < spans; i++)
    if (i < stands) parts.push(...truss(each).map((g) => g.translate(i * each, 0, 0)));
  return parts;
}

/** From the bank north-west of a place in the river to the one south-east of it. */
function banks(land: Land, x: number, z: number): { from: THREE.Vector3; to: THREE.Vector3 } {
  const step = 12;
  const reach = (s: number): THREE.Vector3 => {
    let k = 0;
    while (k < 120 && land.isWater(x + s * k * step, z + s * k * step)) k++;
    return v(x + s * (k + 1) * step, 0, z + s * (k + 1) * step);
  };
  return { from: reach(-1), to: reach(1) };
}

/** The dam of Supung: a wall of concrete between two mountains, and the lake behind it. */
function dam(land: Land): Part[] {
  const middle = toWorld(land.spec, 40.4617, 124.9617);
  // From the bank of Korea to that of China.
  const from = v(middle.x + 408, 0, middle.z + 390);
  const to = v(middle.x - 190, 0, middle.z - 372);
  const long = from.distanceTo(to);
  const lake = 110;
  const river = 28;
  // Across the wall: upright towards the lake, sloping towards the valley (+x of the drawing).
  const section = new THREE.Shape();
  section.moveTo(-5, river - 8);
  section.lineTo(72, river - 8);
  section.lineTo(5, lake - 4);
  section.lineTo(5, lake + 3.5);
  section.lineTo(-5, lake + 3.5);
  const wall = new THREE.ExtrudeGeometry(section, { depth: long, bevelEnabled: false });
  const parts = [paint(wall, CONCRETE)];
  // Piers of the gates along the crest, and the road over them.
  for (let i = 0; i < 27; i++)
    parts.push(box(11, 9, 2.4, 1, lake + 6, long * 0.24 + i * 18, 0x8a867b));
  parts.push(box(7, 1, long * 0.5, 0, lake + 10.8, long * 0.24 + 26 * 9, 0x77746b));
  // The power house at the foot, on the side of Korea.
  parts.push(
    box(24, 30, 170, 74, river + 10, long * 0.2 + 40, 0xa39c8a),
    box(25, 1.5, 172, 74, river + 25.6, long * 0.2 + 40, 0x5d5a54),
  );
  // z of the drawing runs along the wall, x points down the valley, to the south-west.
  const along = to.clone().sub(from).normalize();
  // The slope of the land there is that of the wall itself, blurred: it stands ahead of it.
  const down = v(along.z, 0, -along.x);
  const place = new THREE.Matrix4()
    .makeBasis(down, v(0, 1, 0), along)
    .setPosition(from.clone().addScaledVector(down, 42));
  return parts.map((g) => g.applyMatrix4(place));
}

/** Bridges over the Yalu at Antung, one of them bombed in 1950, and the dam upstream. */
export function landmarks1952(land: Land): Part[] {
  const { x, z } = toWorld(land.spec, 40.118, 124.392);
  const { from, to } = banks(land, x, z);
  const long = from.distanceTo(to);
  const turn = -Math.atan2(to.z - from.z, to.x - from.x);
  const put = (parts: Part[], aside: number): Part[] =>
    parts.map((g) =>
      g.translate(0, 0, aside).rotateY(turn).translate(from.x, land.height(x, z), from.z),
    );
  return [...put(bridge(long, 9, 9), 0), ...put(bridge(long, 9, 4), 78), ...dam(land)];
}
