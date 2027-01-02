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

export const bombPaint = (nuclear = false): THREE.MeshStandardMaterial =>
  new THREE.MeshStandardMaterial({
    color: nuclear ? 0x9ba19c : 0x39403a,
    roughness: nuclear ? 0.45 : 0.7,
    side: THREE.DoubleSide,
  });

/** Half a sphere of silk with its cords, for a canopy one metre wide; it opens towards −z. */
function canopy(): THREE.BufferGeometry {
  const silk = new THREE.SphereGeometry(1, 28, 9, 0, Math.PI * 2, 0, 1.3).rotateX(Math.PI / 2);
  const parts = [silk.translate(0, 0, 1.55).toNonIndexed()];
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2;
    const cord = new THREE.CylinderGeometry(0.004, 0.004, 2.05, 3, 1, true);
    cord
      .translate(0, 1.02, 0)
      .rotateX(Math.PI / 2 - 0.49)
      .rotateZ(a);
    parts.push(cord.toNonIndexed());
  }
  for (const p of parts) p.deleteAttribute('uv');
  const g = mergeGeometries(parts);
  g.computeVertexNormals();
  return g;
}

/** Radius (m) of the parachute that lets a bomb sink as slowly as it does. */
function silkOf(kind: BombId): number {
  const { mass, nuclear } = BOMBS[kind];
  if (!nuclear?.sinks) return 0;
  return Math.sqrt((2 * mass * 9.81) / (0.74 * nuclear.sinks ** 2 * 0.8 * Math.PI));
}

/** Bombs on their way down. */
export class FallingBombs {
  readonly group = new THREE.Group();
  private readonly kinds = new Map<BombId, THREE.InstancedMesh>();
  private readonly material: THREE.MeshStandardMaterial;
  private readonly special: THREE.MeshStandardMaterial;
  private readonly silk: THREE.InstancedMesh;
  private readonly matrix = new THREE.Matrix4();
  private readonly turn = new THREE.Quaternion();
  private readonly at = new THREE.Vector3();
  private readonly along = new THREE.Vector3();
  private readonly size = new THREE.Vector3(1, 1, 1);
  private readonly wide = new THREE.Vector3(1, 1, 1);

  constructor(air: Air) {
    this.material = inAir(bombPaint(), air, createVeil(), 'bombs');
    this.special = inAir(bombPaint(true), air, createVeil(), 'bombs');
    const white = new THREE.MeshStandardMaterial({
      color: 0xe6e2d8,
      roughness: 0.9,
      side: THREE.DoubleSide,
    });
    this.silk = new THREE.InstancedMesh(canopy(), inAir(white, air, createVeil(), 'silk'), 8);
    this.silk.frustumCulled = false;
    this.silk.count = 0;
    this.group.add(this.silk);
  }

  update(bombs: readonly Bomb[], late: number): void {
    for (const m of this.kinds.values()) m.count = 0;
    this.silk.count = 0;
    for (const b of bombs) {
      // In the water only the trail of bubbles shows where it is.
      if (b.run >= 0) continue;
      let m = this.kinds.get(b.kind);
      if (!m) {
        m = new THREE.InstancedMesh(
          bombShape(b.kind),
          b.kt > 0 ? this.special : this.material,
          MOST,
        );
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
      const wide = silkOf(b.kind) * Math.min(1, Math.max(0, (b.age - 1.5) / 8)) ** 1.5;
      if (wide <= 0 || this.silk.count >= 8) continue;
      this.wide.setScalar(wide);
      this.silk.setMatrixAt(this.silk.count++, this.matrix.compose(this.at, this.turn, this.wide));
      this.silk.instanceMatrix.needsUpdate = true;
    }
  }
}

const AHEAD = new THREE.Vector3(0, 0, -1);
