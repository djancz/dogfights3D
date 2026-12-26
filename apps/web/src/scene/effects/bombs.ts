import { BOMBS, type BombId } from '@df3d/aircraft';
import type { Bomb } from '@df3d/sim';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createVeil, inAir } from '../air/in-air.ts';
import type { Air } from '../air/air.ts';

const MOST = 120;

/** A bomb or torpedo with its nose at −z and four fins. */
export function bombShape(kind: BombId): THREE.BufferGeometry {
  const { length, diameter, torpedo } = BOMBS[kind];
  const r = diameter / 2;
  const profile = torpedo
    ? [
        [0, 0],
        [0.58, 0.012],
        [0.88, 0.032],
        [1, 0.06],
        [1, 0.78],
        [0.61, 0.92],
        [0.27, 0.976],
        [0, 1],
      ]
    : [
        [0, 0],
        [0.45, 0.05],
        [0.85, 0.16],
        [1, 0.3],
        [1, 0.58],
        [0.55, 0.84],
        [0.4, 0.86],
        [0, 0.86],
      ];
  const body = new THREE.LatheGeometry(
    profile.map(([w, l]) => new THREE.Vector2(w! * r, l! * length)),
    14,
  )
    .rotateX(Math.PI / 2)
    .translate(0, 0, -length / 2);
  const parts = [body.toNonIndexed()];
  for (let i = 0; i < 4; i++)
    parts.push(
      new THREE.BoxGeometry(0.012, r * 1.15, length * (torpedo ? 0.13 : 0.24))
        .translate(0, r * 0.75, length * (torpedo ? 0.415 : 0.37))
        .rotateZ((i * Math.PI) / 2 + Math.PI / 4)
        .toNonIndexed(),
    );
  for (const p of parts) p.deleteAttribute('uv');
  const g = mergeGeometries(parts);
  g.computeVertexNormals();
  return g;
}

export const bombPaint = (): THREE.MeshStandardMaterial =>
  new THREE.MeshStandardMaterial({ color: 0x39403a, roughness: 0.7, side: THREE.DoubleSide });

/** Bombs on their way down. */
export class FallingBombs {
  readonly group = new THREE.Group();
  private readonly kinds = new Map<BombId, THREE.InstancedMesh>();
  private readonly material: THREE.MeshStandardMaterial;
  private readonly matrix = new THREE.Matrix4();
  private readonly turn = new THREE.Quaternion();
  private readonly at = new THREE.Vector3();
  private readonly along = new THREE.Vector3();
  private readonly size = new THREE.Vector3(1, 1, 1);

  constructor(air: Air) {
    this.material = inAir(bombPaint(), air, createVeil(), 'bombs');
  }

  update(bombs: readonly Bomb[], late: number): void {
    for (const m of this.kinds.values()) m.count = 0;
    for (const b of bombs) {
      // In the water only the trail of bubbles shows where it is.
      if (b.run >= 0) continue;
      let m = this.kinds.get(b.kind);
      if (!m) {
        m = new THREE.InstancedMesh(bombShape(b.kind), this.material, MOST);
        m.frustumCulled = false;
        m.count = 0;
        this.kinds.set(b.kind, m);
        this.group.add(m);
      }
      if (m.count >= MOST) continue;
      const { at: p, velocity: v } = b;
      const k = b.landed ? 0 : late;
      this.at.set(p.x + v.x * k, p.y + v.y * k, p.z + v.z * k);
      this.along.set(v.x, v.y, v.z).normalize();
      this.turn.setFromUnitVectors(AHEAD, this.along);
      m.setMatrixAt(m.count++, this.matrix.compose(this.at, this.turn, this.size));
      m.instanceMatrix.needsUpdate = true;
    }
  }
}

const AHEAD = new THREE.Vector3(0, 0, -1);
