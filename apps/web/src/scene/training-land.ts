import type { Ground } from '@df3d/world';
import * as THREE from 'three';

const CELLS = 72;
const FINEST = 40;
const LEVELS = 6;

/** Ground around the camera in nested grids, each twice as coarse as the one inside it. */
export class TrainingLand {
  readonly group = new THREE.Group();
  private readonly ground: Ground;
  private readonly rings: { mesh: THREE.Mesh; cell: number; x: number; z: number }[] = [];

  constructor(ground: Ground) {
    this.ground = ground;
    const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 });
    for (let level = 0; level < LEVELS; level++) {
      const g = new THREE.BufferGeometry();
      const n = (CELLS + 1) ** 2;
      for (const name of ['position', 'normal', 'color'])
        g.setAttribute(name, new THREE.BufferAttribute(new Float32Array(n * 3), 3));
      const index: number[] = [];
      for (let j = 0; j < CELLS; j++)
        for (let i = 0; i < CELLS; i++) {
          const inner = (k: number): boolean => k >= CELLS / 4 + 1 && k < (3 * CELLS) / 4 - 1;
          if (level > 0 && inner(i) && inner(j)) continue;
          const a = j * (CELLS + 1) + i;
          index.push(a, a + CELLS + 1, a + 1, a + 1, a + CELLS + 1, a + CELLS + 2);
        }
      g.setIndex(index);
      const mesh = new THREE.Mesh(g, material);
      mesh.frustumCulled = false;
      mesh.receiveShadow = level < 2;
      this.group.add(mesh);
      this.rings.push({ mesh, cell: FINEST * 2 ** level, x: NaN, z: NaN });
    }
  }

  /** Moves at most one grid per call, so the work spreads over frames. */
  update(x: number, z: number): void {
    for (const r of this.rings) {
      const snap = r.cell * 4;
      const cx = Math.round(x / snap) * snap;
      const cz = Math.round(z / snap) * snap;
      if (cx === r.x && cz === r.z) continue;
      const first = Number.isNaN(r.x);
      r.x = cx;
      r.z = cz;
      this.fill(r);
      if (!first) return;
    }
  }

  private fill(r: { mesh: THREE.Mesh; cell: number; x: number; z: number }): void {
    const g = r.mesh.geometry;
    const position = g.getAttribute('position') as THREE.BufferAttribute;
    const normal = g.getAttribute('normal') as THREE.BufferAttribute;
    const colour = g.getAttribute('color') as THREE.BufferAttribute;
    const half = (CELLS / 2) * r.cell;
    const side = CELLS + 3;
    const heights = new Float32Array(side * side);
    for (let j = 0; j < side; j++)
      for (let i = 0; i < side; i++)
        heights[j * side + i] = this.ground.height(
          r.x - half + (i - 1) * r.cell,
          r.z - half + (j - 1) * r.cell,
        );
    const n = new THREE.Vector3();
    const c = new THREE.Color();
    const at = (i: number, j: number): number => heights[(j + 1) * side + i + 1]!;
    for (let j = 0; j <= CELLS; j++)
      for (let i = 0; i <= CELLS; i++) {
        const k = j * (CELLS + 1) + i;
        const h = at(i, j);
        position.setXYZ(k, (i - CELLS / 2) * r.cell, h, (j - CELLS / 2) * r.cell);
        n.set(at(i - 1, j) - at(i + 1, j), 2 * r.cell, at(i, j - 1) - at(i, j + 1)).normalize();
        normal.setXYZ(k, n.x, n.y, n.z);
        const wx = r.x + (i - CELLS / 2) * r.cell;
        const wz = r.z + (j - CELLS / 2) * r.cell;
        if (h <= 0.01) c.set(0x24506b);
        else {
          const field = Math.abs(Math.floor(wx / 260) * 7 + Math.floor(wz / 190) * 13) % 5;
          c.set([0x6f7d3d, 0x7f8445, 0x5c7038, 0x968a52, 0x66753f][field]!);
          if (h < 6) c.lerp(new THREE.Color(0xc2b184), 0.7);
          if (n.y < 0.93) c.lerp(new THREE.Color(0x5a5a45), 0.6);
        }
        colour.setXYZ(k, c.r, c.g, c.b);
      }
    position.needsUpdate = normal.needsUpdate = colour.needsUpdate = true;
    r.mesh.position.set(r.x, -0.6 * Math.log2(r.cell / FINEST), r.z);
  }
}
