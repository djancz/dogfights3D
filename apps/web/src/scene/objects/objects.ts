import { TARGETS, type TargetId, type Year } from '@df3d/aircraft';
import { TICK, type Thing } from '@df3d/sim';
import type { MapId } from '@df3d/world';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Session } from '../../game/session.ts';
import type { Air } from '../air/air.ts';
import type { CloudLayer } from '../clouds/layer.ts';
import { standing } from '../land/standing.ts';
import { modelOf } from './models.ts';
import { railway } from './railway.ts';
import { wakeMaterial } from './wake.ts';

/** Farther away (m) nobody sees them any more. */
const SEEN = 60_000;
/** Speed (m/s) from which on the white water behind a ship has its full length. */
const UNDER_WAY = 4;
/** Length and width of the white water behind the ships. */
const WAKES: Partial<Record<TargetId, { long: number; wide: number; stern: number }>> = {
  steamer: { long: 420, wide: 70, stern: 185 },
  destroyer: { long: 620, wide: 95, stern: 280 },
  transport: { long: 560, wide: 95, stern: 250 },
  fleetDestroyer: { long: 760, wide: 110, stern: 340 },
  battleship: { long: 1100, wide: 190, stern: 480 },
  enterprise: { long: 1500, wide: 140, stern: 770 },
  shokaku: { long: 1500, wide: 140, stern: 775 },
  lightCruiser: { long: 1050, wide: 125, stern: 515 },
  usDestroyer: { long: 760, wide: 100, stern: 368 },
};

/** The years of the maps that belong to one time only, the usual one first. */
const YEARS: Partial<Record<MapId, readonly Year[]>> = {
  somme: [1918],
  harz: [1989, 2020],
  yalu: [1952],
  novaya: [1961],
};

const SOUND = new THREE.Color(1, 1, 1);
const BURNT = new THREE.Color(0.16, 0.15, 0.14);
const Y = new THREE.Vector3(0, 1, 0);

interface Kind {
  mesh: THREE.InstancedMesh;
  wake: THREE.InstancedMesh | null;
  things: Thing[];
}

/** Everything on the ground, at sea and tethered in the air that can be hit. */
export class Objects {
  readonly group = new THREE.Group();
  private readonly kinds: Kind[] = [];
  private readonly material: THREE.MeshStandardMaterial;
  private readonly foam: THREE.ShaderMaterial;
  private readonly ballast: THREE.MeshStandardMaterial;
  private line: THREE.Mesh | null = null;
  private readonly geometry = new Map<string, THREE.BufferGeometry>();
  private things: readonly Thing[] | null = null;
  private count = -1;

  constructor(air: Air, clouds: CloudLayer) {
    this.material = standing(air, clouds, SEEN);
    this.foam = wakeMaterial(air);
    this.ballast = standing(air, clouds);
    // The land is drawn coarser far away and would hide a flat strip here and there.
    this.ballast.polygonOffset = true;
    this.ballast.polygonOffsetFactor = this.ballast.polygonOffsetUnits = -8;
  }

  /** Sorts the things of a new battle by kind; each kind is one draw call. */
  private gather({ things, year: flown, ground }: Session): void {
    this.clear();
    this.things = things;
    this.count = things.length;
    // A survey flight can bring a later aircraft to the Somme, or an old one to the Harz.
    const own = ground.map && YEARS[ground.map];
    const year = own && !own.includes(flown) ? own[0]! : flown;
    // Where a side flew two fighters, both stand on its airfields.
    const mixed = year === 1918 || year >= 1989;
    const variant = (t: Thing): number => (mixed && t.kind.startsWith('parked') ? t.id % 2 : 0);
    const byKind = new Map<string, Thing[]>();
    for (const t of things) {
      const key = `${t.kind} ${t.side} ${variant(t)}`;
      byKind.set(key, [...(byKind.get(key) ?? []), t]);
    }
    const train = things.find((t) => t.kind === 'locomotive' && t.track);
    if (train) {
      this.line = new THREE.Mesh(railway(train.track!, ground), this.ballast);
      this.line.frustumCulled = false;
      this.group.add(this.line);
    }
    for (const [of, list] of byKind) {
      const { kind, side } = list[0]!;
      const key = `${of} ${year}`;
      let g = this.geometry.get(key);
      if (!g)
        this.geometry.set(key, (g = mergeGeometries(modelOf(kind, side, year, variant(list[0]!)))));
      const mesh = new THREE.InstancedMesh(g, this.material, list.length);
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.frustumCulled = false;
      const w = WAKES[kind];
      let wake: THREE.InstancedMesh | null = null;
      if (w) {
        const sheet = new THREE.PlaneGeometry(w.wide, w.long)
          .rotateX(-Math.PI / 2)
          .rotateY(Math.PI)
          .translate(0, 0.5, w.stern);
        wake = new THREE.InstancedMesh(sheet, this.foam, list.length);
        wake.frustumCulled = false;
        this.group.add(wake);
      }
      this.group.add(mesh);
      this.kinds.push({ mesh, wake, things: list });
    }
  }

  private clear(): void {
    if (this.line) {
      this.group.remove(this.line);
      this.line.geometry.dispose();
      this.line = null;
    }
    for (const k of this.kinds) {
      this.group.remove(k.mesh);
      k.mesh.dispose();
      if (!k.wake) continue;
      this.group.remove(k.wake);
      k.wake.geometry.dispose();
      k.wake.dispose();
    }
    this.kinds.length = 0;
  }

  update(session: Session): void {
    const { things, time } = session;
    if (things !== this.things || things.length !== this.count) this.gather(session);
    this.foam.uniforms['uTime']!.value = time;
    // Aircraft are drawn between the last two steps; so is everything that moves.
    const late = session.ahead - TICK;
    for (const k of this.kinds) {
      k.things.forEach((t, i) => {
        const shown = pose(t, time, late);
        k.mesh.setMatrixAt(i, matrix);
        k.mesh.setColorAt(i, t.status === 'destroyed' && t.kind !== 'mast' ? BURNT : SOUND);
        if (!k.wake) return;
        // A ship at anchor leaves none, a slow one a short one.
        const way = Math.min(1, Math.hypot(t.velocity.x, t.velocity.z) / UNDER_WAY);
        if (!shown || t.status !== 'whole' || way < 0.05) matrix.makeScale(0, 0, 0);
        else {
          place.set(t.position.x, 0, t.position.z);
          matrix.compose(place, turn.setFromAxisAngle(Y, -t.heading), size.set(way ** 0.5, 1, way));
        }
        k.wake.setMatrixAt(i, matrix);
      });
      k.mesh.instanceMatrix.needsUpdate = true;
      k.mesh.instanceColor!.needsUpdate = true;
      if (k.wake) k.wake.instanceMatrix.needsUpdate = true;
    }
  }

  dispose(): void {
    this.clear();
    for (const g of this.geometry.values()) g.dispose();
    this.material.dispose();
    this.foam.dispose();
    this.ballast.dispose();
  }
}

const matrix = new THREE.Matrix4();
const place = new THREE.Vector3();
const turn = new THREE.Quaternion();
const lean = new THREE.Quaternion();
const size = new THREE.Vector3();
const tilt = new THREE.Euler();

/** Writes into `matrix` how a thing stands, sails, sinks or lies in ruins; false = not there. */
function pose(t: Thing, time: number, late: number): boolean {
  const { position: p, velocity: v } = t;
  const sea = TARGETS[t.kind].on === 'sea';
  const old = t.status === 'destroyed' ? time - t.since : 0;
  let gone = t.status === 'away' && !sea && TARGETS[t.kind].on === 'air';
  place.set(p.x + v.x * late, p.y + v.y * late, p.z + v.z * late);
  size.set(1, 1, 1);
  tilt.set(0, 0, 0);
  if (sea) {
    // A slow swell; a ship that was hit goes down by the stern. A carrier hardly feels it, and its
    // deck has to be where the aircraft on it stand.
    const deck = TARGETS[t.kind].deck;
    const k = deck ? 0 : 1;
    const swell = t.id * 1.7;
    place.y +=
      k * (0.35 * Math.sin(time * 0.5 + swell) - 0.6) - Math.min(old * 0.17, deck ? 40 : 22);
    tilt.set(
      k * 0.012 * Math.sin(time * 0.55 + swell) + Math.min(old * 0.004, 0.3),
      0,
      k * 0.02 * Math.sin(time * 0.42 + swell) + Math.min(old * 0.006, 0.45) * (t.id % 2 ? 1 : -1),
    );
    gone ||= old > (deck ? 240 : 130);
  } else if (TARGETS[t.kind].tethered) {
    place.y -= Math.min(old * 13, p.y);
    if (old > 0) size.set(0.75, Math.max(0.3, 1 - old * 0.05), 0.85);
    tilt.set(
      (t.kind === 'kiteBalloon' ? 0.012 : 0.06) * Math.sin(time * 0.3 + t.id) +
        Math.min(old * 0.1, 0.9),
      0,
      0,
    );
    gone ||= old * 13 > p.y;
  } else if (t.kind === 'flyingBomb') {
    if (t.status === 'falling') tilt.set(-0.7, 0, (time - t.since) * 2.5);
    gone ||= old > 0;
  } else if (old > 0) {
    if (t.kind === 'mast') tilt.set(Math.min(old * old * 0.045, 1.52), 0, 0);
    else
      size.set(
        1,
        Math.max(t.kind === 'hangar' || t.kind === 'tentHangar' ? 0.42 : 0.62, 1 - old * 1.4),
        1,
      );
  }
  if (gone) {
    matrix.makeScale(0, 0, 0);
    return false;
  }
  turn.setFromAxisAngle(Y, -t.heading).multiply(lean.setFromEuler(tilt));
  matrix.compose(place, turn, size);
  return true;
}
