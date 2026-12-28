import { MISSILES, type MissileId } from '@df3d/aircraft';
import type { Missile } from '@df3d/sim';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createVeil, inAir } from '../air/in-air.ts';
import type { Air } from '../air/air.ts';

const MOST = 60;

/** Fins as shares of the length: where they begin, how long they are, and their span in diameters. */
const FINS: Readonly<Record<MissileId, readonly (readonly [number, number, number])[]>> = {
  aim9l: [
    [0.12, 0.075, 4.2],
    [0.83, 0.16, 5],
  ],
  r73: [
    [0.1, 0.05, 2.3],
    [0.2, 0.06, 2.9],
    [0.84, 0.14, 3.1],
  ],
  aim7m: [
    [0.42, 0.11, 5],
    [0.87, 0.11, 4],
  ],
  r27r: [
    [0.2, 0.05, 2.2],
    [0.43, 0.14, 4.2],
    [0.86, 0.12, 3.3],
  ],
  aim120: [
    [0.5, 0.1, 3],
    [0.88, 0.09, 3.5],
  ],
  r60: [
    [0.08, 0.05, 2],
    [0.17, 0.07, 3],
    [0.8, 0.19, 3.4],
  ],
  r3r: [
    [0.14, 0.08, 4],
    [0.84, 0.15, 4.6],
  ],
  // The grids at its end are drawn as short fins.
  r77: [
    [0.42, 0.28, 2.2],
    [0.93, 0.03, 4.2],
  ],
};

/** A missile with its nose at −z, the middle at the origin and two or three sets of four fins. */
export function missileShape(kind: MissileId): THREE.BufferGeometry {
  const { length, diameter, guidance } = MISSILES[kind];
  const r = diameter / 2;
  const white = new THREE.Color(0xd5d8d6);
  const glass = new THREE.Color(guidance === 'heat' ? 0x20242a : 0xb7b09a);
  const band = new THREE.Color(0x8a7a3a);
  // Heat seekers look out through a round window, radars through a pointed cone.
  const nose =
    guidance === 'heat'
      ? [
          [0, 0],
          [0.6, 0.008],
          [0.8, 0.022],
        ]
      : [
          [0, 0],
          [0.45, 0.04],
          [0.8, 0.09],
        ];
  const body = new THREE.LatheGeometry(
    [...nose, [1, 0.12], [1, 0.3], [1, 0.31], [1, 0.33], [1, 1], [0.7, 1], [0, 0.985]].map(
      ([w, l]) => new THREE.Vector2(w! * r, l! * length),
    ),
    12,
  )
    .rotateX(Math.PI / 2)
    .translate(0, 0, -length / 2);
  const parts = [body.toNonIndexed()];
  for (const [from, long, span] of FINS[kind])
    for (let i = 0; i < 4; i++)
      parts.push(
        new THREE.BoxGeometry(0.012, (r * (span - 1)) / 1, long * length)
          .translate(0, r * (1 + (span - 1) / 2), (from + long / 2 - 0.5) * length)
          .rotateZ((i * Math.PI) / 2 + Math.PI / 4)
          .toNonIndexed(),
      );
  for (const p of parts) p.deleteAttribute('uv');
  const g = mergeGeometries(parts);
  g.computeVertexNormals();
  const at = g.getAttribute('position');
  const colours = new Float32Array(at.count * 3);
  for (let i = 0; i < at.count; i++) {
    const along = at.getZ(i) / length + 0.5;
    const window = along < (guidance === 'heat' ? 0.02 : 0.1);
    const c = window ? glass : along > 0.305 && along < 0.335 ? band : white;
    c.toArray(colours, i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(colours, 3));
  return g;
}

export const missilePaint = (): THREE.MeshStandardMaterial =>
  new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5 });

const AHEAD = new THREE.Vector3(0, 0, -1);

/** Missiles on their way. */
export class FlyingMissiles {
  readonly group = new THREE.Group();
  private readonly kinds = new Map<MissileId, THREE.InstancedMesh>();
  private readonly material: THREE.MeshStandardMaterial;
  private readonly matrix = new THREE.Matrix4();
  private readonly turn = new THREE.Quaternion();
  private readonly at = new THREE.Vector3();
  private readonly along = new THREE.Vector3();
  private readonly size = new THREE.Vector3(1, 1, 1);

  constructor(air: Air) {
    this.material = inAir(missilePaint(), air, createVeil(), 'missiles');
  }

  update(missiles: readonly Missile[], late: number): void {
    for (const m of this.kinds.values()) m.count = 0;
    for (const { kind, at: p, velocity: v } of missiles) {
      let mesh = this.kinds.get(kind);
      if (!mesh) {
        mesh = new THREE.InstancedMesh(missileShape(kind), this.material, MOST);
        mesh.frustumCulled = false;
        mesh.count = 0;
        this.kinds.set(kind, mesh);
        this.group.add(mesh);
      }
      if (mesh.count >= MOST) continue;
      this.at.set(p.x + v.x * late, p.y + v.y * late, p.z + v.z * late);
      this.along.set(v.x, v.y, v.z).normalize();
      this.turn.setFromUnitVectors(AHEAD, this.along);
      mesh.setMatrixAt(mesh.count++, this.matrix.compose(this.at, this.turn, this.size));
      mesh.instanceMatrix.needsUpdate = true;
    }
  }
}
