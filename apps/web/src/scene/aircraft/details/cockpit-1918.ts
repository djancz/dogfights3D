import type { AircraftId } from '@df3d/aircraft';
import * as THREE from 'three';
import { coaming, stationAt } from '../body.ts';
import type { Shape } from '../plans.ts';
import { bar, HOLE, pilot, type Bench, type Trim } from './parts.ts';

const LEATHER = 0x4a3321;
const WALNUT = 0x64472c;
const GUN = 0x323532;
const SCARF = 0xcac0a1;

export function openCockpit(b: Bench, shape: Shape): THREE.BufferGeometry {
  const o = shape.openCockpit!;
  const { fuselage } = shape;
  const edge: THREE.Vector3[] = [];
  for (let i = 0; i < 80; i++) {
    const turn = (i / 80) * 2 * Math.PI;
    const z = o.front + ((o.back - o.front) * (1 - Math.cos(turn))) / 2;
    const { x, y } = coaming(fuselage, o, z, Math.sign(Math.sin(turn)));
    edge.push(new THREE.Vector3(x, y + 0.009, z));
  }
  b.add(
    LEATHER,
    new THREE.TubeGeometry(new THREE.CatmullRomCurve3(edge, true), 80, 0.022, 8, true),
  );
  b.add(
    WALNUT,
    new THREE.BoxGeometry(0.39, 0.055, 0.47).translate(0, -0.325, shape.eye.z - 0.07),
    new THREE.BoxGeometry(0.38, 0.32, 0.03).rotateX(-0.15).translate(0, -0.17, o.back - 0.12),
  );
  for (const s of [-1, 1]) {
    const front = new THREE.Vector3(s * 0.3, 0.073, o.front + 0.09);
    const rear = new THREE.Vector3(s * 0.29, 0.08, o.back - 0.06);
    b.add(WALNUT, bar(front, rear, 0.022));
    b.add(WALNUT, bar(front, new THREE.Vector3(s * 0.18, -0.31, o.back - 0.14), 0.013));
  }

  // Three small panes, the middle one raised to keep the slipstream off the pilot's face.
  const z = o.front - 0.085;
  const y = stationAt(fuselage, z).top - 0.017;
  const low = [-0.168, -0.088, 0.088, 0.168].map(
    (x) => new THREE.Vector3(x, y - (0.062 * Math.abs(x)) / 0.168, z + Math.abs(x) * 0.38),
  );
  const high = low.map(
    (p, i) =>
      new THREE.Vector3(p.x * 0.81, p.y + (i === 0 || i === 3 ? 0.093 : 0.158), p.z + 0.065),
  );
  const p: number[] = [];
  const faces: number[] = [];
  for (let i = 0; i < low.length; i++) {
    p.push(...low[i]!.toArray(), ...high[i]!.toArray());
    b.add(GUN, bar(low[i]!, high[i]!, 0.006));
    if (i === 0) continue;
    b.add(GUN, bar(low[i - 1]!, low[i]!, 0.008), bar(high[i - 1]!, high[i]!, 0.005));
    faces.push(2 * i - 2, 2 * i - 1, 2 * i, 2 * i - 1, 2 * i + 1, 2 * i);
  }
  const screen = new THREE.BufferGeometry();
  screen.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  screen.setIndex(faces);
  screen.computeVertexNormals();
  return screen;
}

export function flyer(shape: Shape): Trim[] {
  const { eye } = shape;
  const parts = pilot(eye).slice(0, 4);
  const jacket = new THREE.SphereGeometry(1, 20, 14)
    .scale(0.218, 0.275, 0.139)
    .rotateX(-0.15)
    .translate(eye.x, eye.y - 0.352, eye.z + 0.043);
  parts.push({ geometry: jacket, colour: 0x514138 });
  const collar = new THREE.CapsuleGeometry(0.087, 0.08, 8, 16)
    .scale(1, 1, 0.9)
    .translate(eye.x, eye.y - 0.138, eye.z + 0.02);
  const scarf = new THREE.TorusGeometry(0.094, 0.024, 10, 24)
    .rotateX(Math.PI / 2 + 0.14)
    .translate(eye.x, eye.y - 0.105, eye.z + 0.022);
  const end = new THREE.CapsuleGeometry(0.033, 0.148, 6, 12)
    .scale(0.55, 1, 0.44)
    .rotateX(-0.58)
    .rotateZ(-0.33)
    .translate(eye.x - 0.1, eye.y - 0.165, eye.z - 0.012);
  parts.push(
    { geometry: collar, colour: 0x514138 },
    { geometry: scarf, colour: SCARF },
    { geometry: end, colour: SCARF },
  );
  for (const s of [-1, 1]) {
    parts.push({
      geometry: new THREE.SphereGeometry(0.028, 12, 8)
        .scale(1, 0.86, 0.28)
        .translate(eye.x + s * 0.036, eye.y + 0.03, eye.z - 0.112),
      colour: 0x76736b,
    });
  }
  return parts;
}

/** Ring close to the eye and a bead forward, or a slim Aldis tube above the Vickers. */
export function sight(id: AircraftId, b: Bench, shape: Shape): void {
  const o = shape.openCockpit!;
  const z = o.front - 0.14;
  const x = id === 'albatros5a' ? -0.081 : id === 'se5a' ? 0.107 : 0;
  const y = shape.eye.y - 0.015;
  if (id === 'se5a') {
    const tube = new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.021, 0),
        new THREE.Vector2(0.024, 0),
        new THREE.Vector2(0.024, 0.44),
        new THREE.Vector2(0.021, 0.44),
        new THREE.Vector2(0.021, 0),
      ],
      24,
    )
      .rotateX(-Math.PI / 2)
      .translate(x, y, z);
    b.add(GUN, tube);
    for (const end of [z, z - 0.44]) {
      b.add(GUN, new THREE.TorusGeometry(0.025, 0.005, 8, 18).translate(x, y, end));
    }
    for (const at of [z - 0.045, z - 0.37])
      b.add(GUN, bar({ x, y: 0.43, z: at }, { x, y, z: at }, 0.012));
  } else {
    const bead = id === 'albatros5a' ? -1.6 : z - 0.64;
    const deck = stationAt(shape.fuselage, z).top;
    const nose = stationAt(shape.fuselage, bead).top;
    b.add(GUN, new THREE.TorusGeometry(0.038, 0.0045, 8, 22).translate(x, y, z));
    b.add(GUN, bar({ x, y: deck - 0.02, z }, { x, y: y - 0.036, z }, 0.008));
    b.add(GUN, bar({ x, y: nose - 0.02, z: bead }, { x, y, z: bead }, 0.006));
    b.add(HOLE, new THREE.SphereGeometry(0.008, 10, 8).translate(x, y, bead));
  }
}
