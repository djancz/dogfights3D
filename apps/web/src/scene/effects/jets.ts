import { AIRCRAFT, MISSILES } from '@df3d/aircraft';
import { distance, vec, type Vec3 } from '@df3d/shared';
import {
  DECOY_LIFE,
  pushOf,
  stepDecoy,
  swept,
  type BattleEvent,
  type Decoy,
  type Missile,
  type Plane,
} from '@df3d/sim';
import * as THREE from 'three';

type Kind = Extract<BattleEvent, { kind: 'decoy' }>;

/** The two ways to draw something that glows, and something that drifts away. */
export interface Brush {
  fire(
    now: number,
    at: Vec3,
    velocity: Vec3,
    size: number,
    life: number,
    c: THREE.Color,
    opacity: number,
  ): void;
  puff(
    now: number,
    at: Vec3,
    velocity: Vec3,
    from: number,
    to: number,
    life: number,
    c: THREE.Color,
    opacity: number,
    drag?: number,
    lift?: number,
  ): void;
}

const WHITE = new THREE.Color(0xdfe2e4);
const SOOT = new THREE.Color(0x2b2a2c);
const MAGNESIUM = new THREE.Color(0xfff2d8).multiplyScalar(26);
const ROCKET = new THREE.Color(0xffc27a).multiplyScalar(18);
const FOIL = new THREE.Color(0xc9d2da);
const STILL = vec();

/** Distance (m) between two puffs behind a missile, close to the eye and far from it. */
const NEAR = 5;
const FAR = 26;
/** Farther than this (m) from the eye nobody makes out a flare's smoke. */
const SMOKES = 5000;

/** What missiles, flares and jet engines leave behind in the air. */
export class JetTrails {
  private readonly brush: Brush;
  private readonly flares: { d: Decoy; due: number }[] = [];
  /** Way (m) each missile still has to go until its next puff. */
  private readonly left = new Map<number, number>();

  constructor(brush: Brush) {
    this.brush = brush;
  }

  clear(): void {
    this.flares.length = 0;
    this.left.clear();
  }

  decoy(e: Kind, now: number): void {
    if (e.decoy === 'flare') {
      const { at, velocity } = e;
      const d = { id: 0, kind: e.decoy, by: e.plane, at: { ...at }, velocity: { ...velocity } };
      this.flares.push({ d: { ...d, age: 0 }, due: 0 });
      return;
    }
    // A bundle of foil glitters for a moment and hangs there as a pale cloud.
    this.brush.fire(now, e.at, STILL, 0.7, 0.12, FOIL, 0.8);
    this.brush.puff(now, e.at, STILL, 0.8, 9, 3.4, FOIL, 0.2, 1, -0.4);
  }

  /** The ejecting charge and the first smoke below the aircraft. */
  launch(at: Vec3, velocity: Vec3, now: number): void {
    this.brush.puff(now, at, velocity, 0.4, 2.4, 0.8, WHITE, 0.4);
  }

  advance(missiles: readonly Missile[], now: number, dt: number, eye: Vec3): void {
    for (let i = this.flares.length - 1; i >= 0; i--) {
      const f = this.flares[i]!;
      stepDecoy(f.d, dt);
      if (f.d.age > DECOY_LIFE.flare) {
        this.flares.splice(i, 1);
        continue;
      }
      const dim = Math.min(1, (DECOY_LIFE.flare - f.d.age) * 1.6);
      const away = distance(f.d.at, eye);
      // From far away the glare is all there is to see.
      const size = (0.5 + Math.min(away, 3000) / 700) * dim;
      this.brush.fire(now, f.d.at, f.d.velocity, size, 0.05, MAGNESIUM, 1);
      f.due -= dt;
      if (f.due > 0 || away > SMOKES) continue;
      f.due = 0.045;
      this.brush.puff(now, f.d.at, STILL, 0.35, 2.6, 2.8, WHITE, 0.34, 1.2, 0.4);
    }
    for (const id of this.left.keys()) if (!missiles.some((m) => m.id === id)) this.left.delete(id);
    for (const m of missiles) this.rocket(m, now, dt, eye);
  }

  private rocket(m: Missile, now: number, dt: number, eye: Vec3): void {
    const push = pushOf(m);
    if (push === 0) return;
    const { at: p, velocity: v } = m;
    const speed = Math.max(Math.hypot(v.x, v.y, v.z), 1);
    const tail = MISSILES[m.kind].length / 2;
    const behind = (away: number): Vec3 => {
      const k = away / speed;
      return vec(p.x - v.x * k, p.y - v.y * k, p.z - v.z * k);
    };
    const strong = push > 100;
    this.brush.fire(now, behind(tail + 0.5), v, strong ? 1.1 : 0.6, 0.04, ROCKET, 1);
    const apart = Math.min(FAR, NEAR + distance(p, eye) / 220);
    const way = speed * dt;
    let next = this.left.get(m.id) ?? 0;
    for (; next < way; next += apart)
      this.brush.puff(
        now,
        behind(tail + way - next),
        STILL,
        strong ? 0.7 : 0.4,
        (strong ? 3.6 : 2.4) + apart * 0.12,
        strong ? 7 : 4,
        WHITE,
        strong ? 0.42 : 0.24,
        1,
        0.05,
      );
    this.left.set(m.id, next - way);
  }

  /** Vapour over the wings of a jet that turns hard, and the soot of engines without afterburner. */
  aircraft(
    plane: Plane,
    now: number,
    at: (x: number, y: number, z: number) => Vec3,
    slow: Vec3,
  ): void {
    const spec = AIRCRAFT[plane.type];
    const { engine, wing } = spec;
    if (engine.kind !== 'jet' || plane.status === 'down') return;
    const s = plane.flight;
    // The engines of the MiG-29 were known for their smoke.
    if (plane.type === 'mig29' && s.throttle > 0.6 && s.inflow < 0.2)
      for (const m of engine.mounts)
        this.brush.puff(now, at(m.x, m.y, m.z + 1.5), slow, 0.4, 3.2, 2.2, SOOT, 0.13);
    if (s.load < 5.2 || s.position.y > 9000 || plane.grounded) return;
    const k = Math.min(1, (s.load - 5) / 3);
    const half = wing.span / 2;
    const tip = wing.quarterZ + swept(spec, half);
    for (const side of [-1, 1]) {
      this.brush.puff(now, at(side * half, 0.1, tip + 0.6), STILL, 0.06, 0.4, 0.9, WHITE, 0.3 * k);
      if (s.position.y < 5000)
        this.brush.puff(
          now,
          at(side * half * 0.32, 0.5, wing.quarterZ + 0.8),
          slow,
          0.5,
          1.5,
          0.22,
          WHITE,
          0.32 * k,
        );
    }
  }
}
