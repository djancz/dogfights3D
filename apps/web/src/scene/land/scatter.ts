import { hash2 } from '@df3d/shared';
import { COVER, fieldAt, type Land } from '@df3d/world';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Air } from '../air/air.ts';
import type { CloudLayer } from '../clouds/layer.ts';
import { standing } from './standing.ts';

/** Side of the squares that are filled and emptied as the camera moves (m). */
const SQUARE = 320;
const SEED = 1940;
const NOTHING = new Float32Array(0);

interface Kind {
  mesh: THREE.InstancedMesh;
  /** Places tried in each square. */
  tries: number;
  /** Matrices of what really stands, square by square. */
  standing: Float32Array[];
}

/** Most instances of one kind that are ever drawn. */
const MOST = 9000;

const paint = (g: THREE.BufferGeometry, hex: number): THREE.BufferGeometry => {
  const flat = g.index ? g.toNonIndexed() : g;
  const c = new THREE.Color(hex);
  const n = flat.getAttribute('position').count;
  const a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) c.toArray(a, i * 3);
  flat.setAttribute('color', new THREE.BufferAttribute(a, 3));
  flat.deleteAttribute('uv');
  return flat;
};

/** Rough ball of leaves around the origin. */
function crown(
  r: number,
  x: number,
  y: number,
  z: number,
  hex: number,
  k: number,
  detail = 0,
): THREE.BufferGeometry {
  const g = new THREE.IcosahedronGeometry(r, detail);
  const p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const s =
      0.78 + 0.42 * hash2(k, Math.round(p.getX(i) * 9), Math.round(p.getY(i) * 9 + p.getZ(i) * 31));
    p.setXYZ(i, p.getX(i) * s, p.getY(i) * s * 0.92, p.getZ(i) * s);
  }
  g.computeVertexNormals();
  return paint(g.translate(x, y, z), hex);
}

function tree(): THREE.BufferGeometry {
  return mergeGeometries([
    paint(new THREE.CylinderGeometry(0.28, 0.42, 4, 5).translate(0, 1.6, 0), 0x3a2f22),
    crown(3.6, 0, 6.4, 0, 0x4f6a2b, 1, 1),
    crown(2.5, 2.1, 4.9, 1, 0x445c25, 2),
    crown(2.4, -1.8, 5.2, -1.1, 0x587431, 3),
  ]);
}

/** A piece of wood: many crowns, no trunks, because nobody sees them from the air. */
function grove(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 9; i++) {
    const a = i * 2.4;
    const d = 3.6 * Math.sqrt(i);
    parts.push(
      crown(
        3.4 + 1.6 * hash2(5, i, 1),
        Math.cos(a) * d,
        5 + 2.4 * hash2(5, i, 2),
        Math.sin(a) * d,
        [0x415824, 0x4f6a2b, 0x394f1f, 0x5b7230][i % 4]!,
        i + 9,
      ),
    );
  }
  return mergeGeometries(parts);
}

function house(): THREE.BufferGeometry {
  const roof = new THREE.CylinderGeometry(0, 1, 1, 4, 1).rotateY(Math.PI / 4);
  roof.scale(6.3, 3.2, 4.6).translate(0, 7, 0);
  return mergeGeometries([
    paint(new THREE.BoxGeometry(8, 5.6, 6).translate(0, 2.7, 0), 0x9a8468),
    paint(roof, 0x6b3626),
    paint(new THREE.BoxGeometry(0.9, 2.4, 0.9).translate(2.4, 7.6, 0), 0x5a3a2c),
  ]);
}

/** Nothing grows on the face of a cliff. */
const steep = (land: Land, x: number, z: number): boolean =>
  Math.abs(land.height(x + 25, z) - land.height(x - 25, z)) +
    Math.abs(land.height(x, z + 25) - land.height(x, z - 25)) >
  26;

/** Trees and houses near the camera. Farther away the ground shader stands for them. */
export class Scatter {
  readonly group = new THREE.Group();
  private readonly land: Land;
  private readonly side: number;
  private readonly kinds: Record<'tree' | 'grove' | 'house', Kind>;
  /** Which square fills each place of the ring. */
  private readonly filled: (string | null)[];

  constructor(land: Land, air: Air, clouds: CloudLayer, distance: number, density: number) {
    this.land = land;
    this.side = Math.ceil(distance / SQUARE) * 2 + 1;
    const squares = this.side ** 2;
    this.filled = Array.from({ length: squares }, () => null);
    const material = standing(air, clouds, distance);
    const make = (g: THREE.BufferGeometry, tries: number): Kind => {
      const mesh = new THREE.InstancedMesh(g, material, MOST);
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.count = 0;
      mesh.frustumCulled = false;
      this.group.add(mesh);
      return {
        mesh,
        tries: Math.max(1, Math.round(tries * density)),
        standing: Array.from({ length: squares }, () => NOTHING),
      };
    };
    this.kinds = { tree: make(tree(), 9), grove: make(grove(), 60), house: make(house(), 26) };
  }

  /** Fills a few squares that came near; the work is spread over frames. */
  update(x: number, z: number, most = 6): void {
    const half = (this.side - 1) / 2;
    const cx = Math.round(x / SQUARE);
    const cz = Math.round(z / SQUARE);
    let done = 0;
    // From the camera outwards, so that the nearest gaps close first.
    for (let ring = 0; ring <= half && done < most; ring++)
      for (let j = -ring; j <= ring && done < most; j++)
        for (let i = -ring; i <= ring && done < most; i++) {
          if (Math.max(Math.abs(i), Math.abs(j)) !== ring) continue;
          const sx = cx + i;
          const sz = cz + j;
          const wrap = (v: number): number => ((v % this.side) + this.side) % this.side;
          const place = wrap(sz) * this.side + wrap(sx);
          const name = `${sx},${sz}`;
          if (this.filled[place] === name) continue;
          this.filled[place] = name;
          this.fill(place, sx, sz);
          done++;
        }
    if (done > 0) this.collect();
  }

  /** Lines up everything that stands, so that nothing else reaches the graphics card. */
  private collect(): void {
    for (const k of Object.values(this.kinds)) {
      let n = 0;
      const all = k.mesh.instanceMatrix.array as Float32Array;
      for (const s of k.standing) {
        if (n + s.length > all.length) break;
        all.set(s, n);
        n += s.length;
      }
      k.mesh.count = n / 16;
      k.mesh.instanceMatrix.clearUpdateRanges();
      k.mesh.instanceMatrix.addUpdateRange(0, n);
      k.mesh.instanceMatrix.needsUpdate = true;
    }
  }

  private fill(place: number, sx: number, sz: number): void {
    const { land } = this;
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const up = new THREE.Vector3(0, 1, 0);
    const scale = new THREE.Vector3();
    const at = new THREE.Vector3();
    const inside =
      Math.abs(sx * SQUARE) < land.halfWidth - SQUARE &&
      Math.abs(sz * SQUARE) < land.halfDepth - SQUARE;
    let salt = 0;
    for (const [name, kind] of Object.entries(this.kinds)) {
      salt += 1000;
      const found: number[] = [];
      for (let k = 0; k < kind.tries; k++) {
        const u = hash2(SEED + salt, sx * 131 + k, sz);
        const v = hash2(SEED + salt + 1, sx * 131 + k, sz);
        const x = (sx + u - 0.5) * SQUARE;
        const z = (sz + v - 0.5) * SQUARE;
        const c = inside ? land.coverAt(x, z) : COVER.water;
        const stands =
          name === 'grove'
            ? c === COVER.trees
            : name === 'house'
              ? c === COVER.town
              : c === COVER.grass || (c === COVER.crops && k % 3 === 0);
        if (!stands || steep(land, x, z) || fieldAt(land, x, z, 130)) continue;
        const r = hash2(SEED + salt + 2, sx * 131 + k, sz);
        at.set(x, land.height(x, z) - 0.6, z);
        // Houses stand along streets, trees anyhow.
        q.setFromAxisAngle(
          up,
          name === 'house' ? (Math.floor(r * 4) * Math.PI) / 2 + 0.3 : r * 6.28,
        );
        const s = name === 'house' ? 0.85 + 0.5 * r : 0.75 + 0.6 * r;
        scale.set(s * (name === 'house' && k % 4 === 0 ? 1.9 : 1), s, s);
        found.push(...m.compose(at, q, scale).elements);
      }
      kind.standing[place] = found.length > 0 ? new Float32Array(found) : NOTHING;
    }
  }

  dispose(): void {
    for (const k of Object.values(this.kinds)) {
      k.mesh.geometry.dispose();
      k.mesh.dispose();
    }
    (this.kinds.tree.mesh.material as THREE.Material).dispose();
  }
}
