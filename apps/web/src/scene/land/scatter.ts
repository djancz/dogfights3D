import { hash2 } from '@df3d/shared';
import { COVER, fieldAt, type Land } from '@df3d/world';
import * as THREE from 'three';
import type { Air } from '../air/air.ts';
import type { CloudLayer } from '../clouds/layer.ts';
import { linesOf, type Lines } from './lines.ts';
import { MODERN_PLANTS } from './plants-1989.ts';
import { PLANTS, SPRING_PLANTS, type Plant } from './plants.ts';
import { rowsOf } from './rows.ts';
import { standing } from './standing.ts';

/** Side of the squares that are filled and emptied as the camera moves (m). */
const SQUARE = 320;
const SEED = 1940;
const NOTHING = new Float32Array(0);

interface Kind {
  plant: Pick<Plant, 'dense'>;
  mesh: THREE.InstancedMesh;
  /** Places tried in each square. */
  tries: number;
  /** Matrices of what really stands, square by square. */
  standing: Float32Array[];
}

interface Grown extends Kind {
  plant: Plant;
}

/** Things that stand in a row, sorted into the squares beforehand. */
interface Placed extends Kind {
  squares: ReadonlyMap<string, Float32Array>;
}

/** Most instances of one kind that are ever drawn. */
const MOST = 9000;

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
  private readonly lines: Lines | null;
  private readonly grown: Grown[];
  private readonly placed: Placed[];
  /** Which square fills each place of the ring. */
  private readonly filled: (string | null)[];

  constructor(land: Land, air: Air, clouds: CloudLayer, distance: number, density: number) {
    this.land = land;
    this.lines = linesOf(land.spec);
    this.side = Math.ceil(distance / SQUARE) * 2 + 1;
    const squares = this.side ** 2;
    this.filled = Array.from({ length: squares }, () => null);
    const material = standing(air, clouds, distance);
    const plants = land.spec.modern
      ? MODERN_PLANTS
      : land.spec.front
        ? SPRING_PLANTS
        : PLANTS[land.spec.climate];
    const kind = (
      model: THREE.BufferGeometry,
      look: THREE.Material,
      most: number,
    ): Omit<Kind, 'plant'> => {
      const mesh = new THREE.InstancedMesh(model, look, most);
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.count = 0;
      mesh.frustumCulled = false;
      this.group.add(mesh);
      return { mesh, tries: 0, standing: Array.from({ length: squares }, () => NOTHING) };
    };
    this.grown = plants.map((plant) => ({
      ...kind(plant.model(), material, plant.most ?? MOST),
      plant,
      tries: Math.max(1, Math.round(plant.tries * density)),
    }));
    this.placed = rowsOf(land, SQUARE).map(({ model, squares: there, seen, most }) => ({
      ...kind(model, seen < distance ? standing(air, clouds, seen) : material, most),
      plant: {},
      squares: there,
    }));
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
    if (done > 0) this.collect(cx, cz);
  }

  /** Lines up everything that stands, so that nothing else reaches the graphics card. */
  private collect(cx: number, cz: number): void {
    // The nearest squares first: in a jungle there is more than can be drawn.
    const wrap = (v: number): number => ((v % this.side) + this.side) % this.side;
    const half = (this.side - 1) / 2;
    const order: { place: number; far: number }[] = [];
    for (let j = -half; j <= half; j++)
      for (let i = -half; i <= half; i++)
        order.push({ place: wrap(cz + j) * this.side + wrap(cx + i), far: i * i + j * j });
    order.sort((a, b) => a.far - b.far);
    for (const k of [...this.grown, ...this.placed]) {
      let n = 0;
      const all = k.mesh.instanceMatrix.array as Float32Array;
      for (const { place, far } of order) {
        const there = k.standing[place]!;
        const share = k.plant.dense ? 1 - 0.75 * Math.min(1, Math.sqrt(far) / half) : 1;
        const s =
          share < 1 ? there.subarray(0, Math.ceil((there.length / 16) * share) * 16) : there;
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
    for (const kind of this.placed)
      kind.standing[place] = kind.squares.get(`${sx},${sz}`) ?? NOTHING;
    for (const kind of this.grown) {
      const { plant } = kind;
      salt += 1000;
      const found: number[] = [];
      for (let k = 0; k < kind.tries; k++) {
        const u = hash2(SEED + salt, sx * 131 + k, sz);
        const v = hash2(SEED + salt + 1, sx * 131 + k, sz);
        const x = (sx + u - 0.5) * SQUARE;
        const z = (sz + v - 0.5) * SQUARE;
        const c = inside ? land.coverAt(x, z) : COVER.water;
        if (!plant.stands(c, k) || steep(land, x, z) || fieldAt(land, x, z, 130)) continue;
        const r = hash2(SEED + salt + 2, sx * 131 + k, sz);
        if (this.lines?.isOpen(x, z) || (plant.suits && !plant.suits(land, x, z, r))) continue;
        at.set(x, land.height(x, z) - 0.6, z);
        q.setFromAxisAngle(up, plant.turn(r));
        scale.set(...plant.scale(r, k));
        found.push(...m.compose(at, q, scale).elements);
      }
      kind.standing[place] = found.length > 0 ? new Float32Array(found) : NOTHING;
    }
  }

  dispose(): void {
    for (const { mesh } of [...this.grown, ...this.placed]) {
      mesh.geometry.dispose();
      (mesh.material as THREE.Material).dispose();
      mesh.dispose();
    }
  }
}
