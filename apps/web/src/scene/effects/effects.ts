import { AIRCRAFT, TARGETS, WEAPONS, type WeaponId } from '@df3d/aircraft';
import { distance, rotate, vec, type Vec3 } from '@df3d/shared';
import type { BattleEvent, Bomb, Plane, Thing } from '@df3d/sim';
import * as THREE from 'three';
import type { PlaneView, Session } from '../../game/session.ts';
import { airCooled } from '../../readings.ts';
import type { Air } from '../air/air.ts';
import { Chutes } from './chutes.ts';
import { JetTrails } from './jets.ts';
import { Particles, type Puff } from './particles.ts';
import { Tracers } from './tracers.ts';

const colour = (hex: number, k = 1): THREE.Color => new THREE.Color(hex).multiplyScalar(k);
const SMOKE = colour(0x16151a);
const GREY = colour(0x8b8c90);
const STEAM = colour(0xe8ecef);
const DUST = colour(0x8a7a5a);
const SPRAY = colour(0xe6f0f4);
const FLAME = colour(0xff6a14, 9);
const FLASH = colour(0xffc873, 16);
const SPARK = colour(0xffb050, 12);
const STILL = vec();

const TRACER: Readonly<Record<WeaponId, THREE.Color>> = {
  // The burning phosphorus of 1918 left thin, pale threads.
  vickers: colour(0xffe2b8, 8),
  lewis: colour(0xffe2b8, 8),
  lmg08: colour(0xfff0c0, 8),
  parabellum: colour(0xfff0c0, 8),
  browning303: colour(0xffcf8a, 11),
  browning50: colour(0xffb27a, 14),
  mg17: colour(0xffe9a0, 11),
  mgffm: colour(0xff8a3a, 16),
  mg131: colour(0xffdc88, 13),
  mg151: colour(0xff9444, 17),
  mg15: colour(0xb8ffa8, 9),
  flak38: colour(0xffb060, 15),
  ho103: colour(0xffd890, 13),
  mk108: colour(0xff9444, 20),
  type97: colour(0xffe2a0, 11),
  type99: colour(0xff9040, 16),
  browning30: colour(0xffcf8a, 11),
  type92: colour(0xffe2a0, 11),
  bofors: colour(0xff7040, 20),
  m61: colour(0xffb070, 15),
  gau22: colour(0xffb070, 17),
  browning50m3: colour(0xffb27a, 14),
  nr23: colour(0xff9a50, 17),
  am23: colour(0xff9a50, 17),
  n37: colour(0xff8a44, 21),
  gsh23: colour(0xffa860, 16),
  bk27: colour(0xffb070, 18),
  gsh301: colour(0xffa050, 20),
};

/** Turns events and the state of damaged aircraft into smoke, fire and flying pieces. */
export class Effects {
  readonly group = new THREE.Group();
  private readonly smoke = new Particles(9000, false);
  private readonly glow = new Particles(1800, true);
  private readonly tracers = new Tracers();
  private readonly chutes = new Chutes();
  private readonly jets = new JetTrails({
    fire: (...a) => this.fire(...a),
    puff: (...a) => this.puff(...a),
  });
  private readonly due = new Map<number, number>();
  private eye: Vec3 = STILL;

  constructor() {
    this.group.add(this.smoke.mesh, this.glow.mesh, this.tracers.mesh, this.chutes.group);
  }

  clear(): void {
    this.smoke.clear();
    this.glow.clear();
    this.jets.clear();
    this.chutes.clear();
    this.due.clear();
  }

  handle(e: BattleEvent, session: Session): void {
    const now = session.time;
    const plane =
      'plane' in e ? session.views().find((v) => v.plane.id === e.plane)?.plane : undefined;
    const own = plane?.flight.velocity ?? STILL;
    switch (e.kind) {
      case 'shot':
        this.fire(now, e.at, own, WEAPONS[e.weapon].explosive ? 0.42 : 0.24, 0.035, FLASH, 0.9);
        break;
      case 'hit': {
        const big = WEAPONS[e.weapon].explosive;
        this.fire(now, e.at, own, big ? 1.5 : 0.35, big ? 0.11 : 0.05, big ? FLASH : SPARK, 1);
        this.puff(now, e.at, own, big ? 1.1 : 0.3, big ? 3.4 : 1.1, big ? 0.9 : 0.4, GREY, 0.5);
        break;
      }
      case 'splash':
        this.puff(
          now,
          e.at,
          vec(0, e.water ? 9 : 4, 0),
          0.3,
          e.water ? 1.6 : 2.2,
          0.9,
          e.water ? SPRAY : DUST,
          0.7,
        );
        break;
      case 'break':
        this.blast(now, e.at, own, 1.6);
        break;
      case 'fire':
        this.fire(now, plane?.flight.position ?? STILL, own, 2.6, 0.3, FLAME, 1);
        break;
      case 'bailout':
        this.chutes.open(e.at, e.velocity);
        break;
      case 'crash':
        if (e.water) this.fountain(now, e.at);
        else this.blast(now, e.at, vec(0, 5, 0), 5.5);
        break;
      case 'strike': {
        const big = WEAPONS[e.weapon].explosive;
        this.fire(now, e.at, STILL, big ? 1.4 : 0.4, 0.07, big ? FLASH : SPARK, 1);
        this.puff(now, e.at, vec(0, 3, 0), 0.4, big ? 3 : 1.5, 0.9, GREY, 0.45);
        break;
      }
      case 'gunfire':
        this.fire(now, e.at, vec(0, 8, 0), 3.2, 0.08, FLASH, 1);
        this.puff(now, e.at, vec(0, 10, 0), 1, 6, 1.6, GREY, 0.4);
        break;
      case 'blast':
        this.explosion(now, e.at, e.radius, e.cause, e.surface);
        break;
      case 'plunge':
        // A torpedo makes a tall splash; one that breaks up more than that.
        for (let i = 0; i < (e.runs ? 16 : 34); i++) {
          const up = vec(0, 8 + Math.random() * (e.runs ? 7 : 13), 0);
          this.puff(now, e.at, burst(up, 2.4), 0.5, 3.6, 1.6, SPRAY, 0.75, 0.7, -9);
        }
        break;
      case 'touchdown':
        // Planks give no dust.
        if (session.ground.deckAt?.(e.at.x, e.at.z)) break;
        for (let i = 0; i < (e.belly ? 14 : 5); i++)
          this.puff(now, e.at, burst(scaled(own, 0.25), 2.5), 0.5, 3.6, 1.8, DUST, 0.42);
        break;
      case 'launch':
        this.jets.launch(e.at, own, now);
        break;
      case 'decoy':
        this.jets.decoy(e, now);
        break;
      case 'lost':
      case 'bomb':
      case 'destroyed':
      case 'away':
      case 'serviced':
        break;
    }
  }

  /** Lets time pass: new smoke behind the aircraft, parachutes sink. */
  advance(session: Session, dt: number): void {
    for (const v of session.views()) this.trail(v, session.time, dt);
    for (const t of session.things) this.smoulder(t, session.time, dt);
    for (const b of session.bombs) if (b.run >= 0) this.bubbles(b, session.time, dt);
    this.jets.advance(session.missiles, session.time, dt, this.eye);
    this.chutes.update(dt, session.ground);
  }

  /** Brings the picture up to date before it is drawn. */
  update(session: Session, air: Air, eye: Vec3): void {
    this.eye = eye;
    this.tracers.update(session.shots, session.ahead, TRACER);
    this.smoke.update(session.time + session.ahead, air);
    this.glow.update(session.time + session.ahead, air);
  }

  /** Smoke, steam and flames behind a damaged aircraft; vapour at the wing tips in hard turns. */
  private trail(v: PlaneView, now: number, dt: number): void {
    const { plane } = v;
    if (plane.status === 'gone') return;
    const s = plane.flight;
    const d = plane.damage;
    const spec = AIRCRAFT[plane.type];
    let due = (this.due.get(plane.id) ?? 0) + dt;
    const every = 0.028;
    while (due > every) {
      due -= every;
      const back = due;
      const at = (x: number, y: number, z: number): Vec3 => {
        const p = rotate(vec(), v.attitude, vec(x, y, z));
        return {
          x: v.position.x + p.x - s.velocity.x * back,
          y: v.position.y + p.y - s.velocity.y * back,
          z: v.position.z + p.z - s.velocity.z * back,
        };
      };
      const slow = scaled(s.velocity, 0.16);
      this.dust(plane, at, slow, now);
      this.jets.aircraft(plane, now, at, slow);
      spec.engine.mounts.forEach((m, i) => {
        const hurt = 1 - s.health.engines[i]!;
        const place = at(m.x, m.y + 0.2, m.z + 1.6);
        if (hurt > 0.12 || s.heat > 1.02)
          this.puff(
            now,
            place,
            slow,
            0.5,
            3.4 + hurt * 3,
            1.3 + hurt * 2,
            hurt > 0.5 ? SMOKE : GREY,
            0.18 + 0.4 * hurt,
          );
      });
      if (d.coolantLeak > 0 && s.coolant > 0.01) {
        const m = spec.engine.mounts[0]!;
        // Coolant boils away white, oil burns on the exhaust and leaves a dark haze.
        if (airCooled(spec))
          this.puff(now, at(m.x + 0.3, m.y - 0.6, m.z + 1.6), slow, 0.3, 2.2, 1.4, SMOKE, 0.2);
        else this.puff(now, at(m.x + 0.9, -0.5, 0.8), slow, 0.3, 2.4, 1.6, STEAM, 0.34);
      }
      if (d.fuelLeak > 0.04 && s.fuel > 0)
        this.puff(now, at(0.3, -0.4, 0.6), slow, 0.18, 1.5, 0.9, STEAM, 0.2);
      if (d.fire > 0) {
        const m = spec.engine.mounts[0]!;
        const k = 0.7 + d.fire * 1.8;
        this.fire(
          now,
          at(m.x, m.y + 0.1, m.z + 1.9),
          scaled(s.velocity, 0.72),
          k,
          0.22,
          FLAME,
          0.85,
        );
        this.puff(now, at(m.x, m.y + 0.4, m.z + 3), slow, 0.8, 5.5, 3.2, SMOKE, 0.62);
      }
      if (spec.engine.kind !== 'jet' && s.load > 4.6 && s.position.y > 1200) {
        const tip = spec.wing.span / 2;
        for (const side of [-1, 1])
          this.puff(
            now,
            at(side * tip, 0.1, 0.5),
            STILL,
            0.05,
            0.35,
            0.7,
            STEAM,
            0.05 * (s.load - 4.4),
          );
      }
    }
    this.due.set(plane.id, due);
  }

  /** Fires that go on after something was destroyed, smoke of ships, the jet of a flying bomb. */
  private smoulder(t: Thing, now: number, dt: number): void {
    const { position: p, velocity: v } = t;
    if (t.kind === 'flyingBomb' && t.status !== 'destroyed') {
      if (t.status === 'away' || distance(p, this.eye) > 4000) return;
      const back = { x: -v.x / Math.max(t.speed, 1), z: -v.z / Math.max(t.speed, 1) };
      const at = vec(p.x + back.x * 4.4, p.y + 0.95, p.z + back.z * 4.4);
      this.fire(now, at, scaled(v, 0.93), 0.75, 0.09, FLAME, 0.9);
      return;
    }
    const spec = TARGETS[t.kind];
    const steams = t.kind === 'steamer' || t.kind === 'locomotive' || t.kind === 'destroyer';
    const age = now - t.since;
    const burning = t.status === 'destroyed' && spec.burns && age < 200;
    // A carrier burns long before it goes down.
    const hurt = spec.deck && t.status === 'whole' ? t.damage / spec.toughness : 0;
    if (hurt > 0.25) return this.shipFire(t, hurt, now, dt);
    if (!burning && !(steams && t.status === 'whole' && t.speed > 0)) return;
    const near = distance(p, this.eye);
    if (near > (burning ? 14_000 : 5000)) return;
    const due = (this.due.get(t.id) ?? 0) + dt;
    const every = burning ? 0.22 : 0.5;
    if (due < every) {
      this.due.set(t.id, due);
      return;
    }
    this.due.set(t.id, 0);
    if (!burning) {
      const top = t.kind === 'locomotive' ? 4.6 : t.kind === 'steamer' ? 21 : 12;
      const ahead = t.kind === 'locomotive' ? 7 : -6;
      const k = ahead / Math.max(t.speed, 0.1);
      const at = vec(p.x + v.x * k, p.y + top, p.z + v.z * k);
      const c = t.kind === 'locomotive' ? STEAM : SMOKE;
      this.puff(now, at, vec(0.8, 2.2, 0), 1, 9, 8, c, 0.16, 0.3, 0.05);
      return;
    }
    const size = Math.min(2.4, 0.6 + spec.toughness / 700);
    const falling = spec.tethered ? Math.min(age * 13, p.y) : 0;
    if (spec.tethered && falling >= p.y) return;
    const wander = (): number => (Math.random() - 0.5) * 6 * size;
    const at = vec(p.x + wander(), p.y + 2 * size - falling, p.z + wander());
    this.puff(now, at, vec(1.6, 5.5, 0.4), 2.2 * size, 13 * size, 11, SMOKE, 0.55, 0.25, 0.1);
    if (age < 130) this.fire(now, at, vec(0, 3, 0), 3.4 * size, 0.5, FLAME, 0.9);
  }

  /** The white trail of a torpedo; it lies on the water behind it for a while. */
  private bubbles(b: Bomb, now: number, dt: number): void {
    const key = -b.id;
    const due = (this.due.get(key) ?? 0) + dt;
    if (due < 0.14 || distance(b.at, this.eye) > 7000) return void this.due.set(key, due);
    this.due.set(key, 0);
    const at = vec(b.at.x + (Math.random() - 0.5) * 0.8, 0.7, b.at.z + (Math.random() - 0.5) * 0.8);
    this.puff(now, at, STILL, 0.9, 2.6, 15, SPRAY, 0.5, 0, 0);
  }

  /** Fires on the deck of a ship that sails on, the more the worse it is hit. */
  private shipFire(t: Thing, hurt: number, now: number, dt: number): void {
    const { position: p, velocity: v } = t;
    const due = (this.due.get(t.id) ?? 0) + dt;
    if (due < 0.16 || distance(p, this.eye) > 16_000) return void this.due.set(t.id, due);
    this.due.set(t.id, 0);
    const { y, length } = TARGETS[t.kind].deck!;
    const long = length * 0.32;
    const fires = hurt > 0.65 ? 3 : hurt > 0.45 ? 2 : 1;
    for (let i = 0; i < fires; i++) {
      // Always at the same places of the ship: ahead, astern, amidships.
      const along = [0.7, -0.75, 0.1][i]! * long;
      const at = vec(
        p.x + Math.sin(t.heading) * along + (Math.random() - 0.5) * 9,
        y + 1.5,
        p.z - Math.cos(t.heading) * along + (Math.random() - 0.5) * 9,
      );
      const drift = vec(v.x * 0.35, 6.5, v.z * 0.35);
      this.puff(now, at, drift, 4, 22, 12, SMOKE, 0.5, 0.2, 0.1);
      this.fire(now, at, vec(v.x, 3, v.z), 5.5 * (0.6 + hurt), 0.55, FLAME, 0.85);
    }
  }

  private explosion(
    now: number,
    at: Vec3,
    radius: number,
    cause: 'bomb' | 'flak' | 'thing' | 'missile',
    surface: 'air' | 'land' | 'water',
  ): void {
    if (cause === 'flak') {
      this.fire(now, at, STILL, 3.4, 0.1, FLASH, 1);
      for (let i = 0; i < 5; i++)
        this.puff(now, at, burst(STILL, 5), 1.4, 6.5, 6 + Math.random() * 5, SMOKE, 0.75, 2.4, 0.1);
      return;
    }
    const size = radius / (cause === 'missile' ? 7 : 9);
    if (surface === 'water') {
      for (let i = 0; i < 46; i++) {
        const v = burst(vec(0, (13 + Math.random() * 17) * Math.sqrt(size), 0), 2.4 * size);
        this.puff(now, at, v, size * 0.5, size * 2, 3 + Math.random() * 2, SPRAY, 0.8, 0.5, -9);
      }
      this.fire(now, at, STILL, size * 1.6, 0.1, FLASH, 1);
      return;
    }
    this.blast(now, at, vec(0, 7, 0), size);
    if (surface !== 'land') return;
    for (let i = 0; i < 16; i++) {
      const v = burst(vec(0, 10 + Math.random() * 14, 0), 2.6 * size);
      this.puff(now, at, v, size * 0.6, size * 2.8, 4 + Math.random() * 5, DUST, 0.75, 0.9, -3);
    }
  }

  /** Grass and earth behind the wheels, and much more of it behind a sliding hull. */
  private dust(
    plane: Plane,
    at: (x: number, y: number, z: number) => Vec3,
    slow: Vec3,
    now: number,
  ): void {
    const { touch, velocity } = plane.flight;
    const speed = Math.hypot(velocity.x, velocity.z);
    const { main } = AIRCRAFT[plane.type].gear;
    if (touch.belly && speed > 4 && !touch.deck)
      this.puff(now, at(0, -0.6, 1.5), slow, 0.7, 5.5, 2.6, DUST, 0.5);
    // Jets roll on concrete: nothing but their hull raises dust there.
    if (speed < 11 || AIRCRAFT[plane.type].engine.kind === 'jet' || touch.deck) return;
    for (const [i, side] of [-1, 1].entries())
      if (touch.wheels[i]! > 0 && Math.random() < 0.55)
        this.puff(now, at(side * main.x, main.y, main.z + 0.6), slow, 0.25, 2.1, 1.3, DUST, 0.2);
  }

  private blast(now: number, at: Vec3, velocity: Vec3, size: number): void {
    for (let i = 0; i < 9; i++)
      this.fire(
        now,
        at,
        burst(velocity, size * 3),
        size * 0.9,
        0.35 + Math.random() * 0.35,
        FLAME,
        0.9,
      );
    this.fire(now, at, velocity, size * 2.2, 0.12, FLASH, 1);
    for (let i = 0; i < 16; i++)
      this.puff(
        now,
        at,
        burst(scaled(velocity, 0.4), size * 2.4),
        size * 0.5,
        size * 2.6,
        3 + Math.random() * 4,
        SMOKE,
        0.7,
      );
  }

  private fountain(now: number, at: Vec3): void {
    for (let i = 0; i < 46; i++) {
      const v = burst(vec(0, 17 + Math.random() * 15, 0), 6);
      this.puff(now, at, v, 0.9, 5.5, 2.2 + Math.random() * 1.4, SPRAY, 0.75, 0.7, -9);
    }
  }

  private fire(
    now: number,
    at: Vec3,
    velocity: Vec3,
    size: number,
    life: number,
    c: THREE.Color,
    opacity: number,
  ): void {
    this.glow.add(
      { at, velocity, life, from: size * 0.6, to: size, colour: c, opacity, drag: 1.5, lift: 0 },
      now,
      Math.random(),
    );
  }

  private puff(
    now: number,
    at: Vec3,
    velocity: Vec3,
    from: number,
    to: number,
    life: number,
    c: THREE.Color,
    opacity: number,
    drag = 1.6,
    lift = 0.6,
  ): void {
    const p: Puff = { at, velocity, life, from, to, colour: c, opacity, drag, lift };
    this.smoke.add(p, now, Math.random());
  }
}

const scaled = (v: Vec3, k: number): Vec3 => ({ x: v.x * k, y: v.y * k, z: v.z * k });
const burst = (v: Vec3, k: number): Vec3 => ({
  x: v.x + (Math.random() - 0.5) * k * 2,
  y: v.y + (Math.random() - 0.3) * k * 2,
  z: v.z + (Math.random() - 0.5) * k * 2,
});
