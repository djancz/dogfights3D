import { AIRCRAFT, WEAPONS, type Side } from '@df3d/aircraft';
import {
  createRng,
  distance,
  dot,
  fromHeading,
  normalize,
  quat,
  rotate,
  set,
  unrotate,
  vec,
  type Rng,
  type Vec3,
} from '@df3d/shared';
import { fromField, type Ground } from '@df3d/world';
import {
  buildAirframe,
  createFlight,
  idleCommand,
  stepControls,
  stepFlight,
  type Airframe,
  type PilotCommand,
} from '../flight/index.ts';
import { headHome, parkingPlace, useField } from './bot/airfield.ts';
import { flyBomber, stepTurrets } from './bot/bomber.ts';
import { flyFighter, type Surroundings } from './bot/fighter.ts';
import { createMind } from './bot/mind.ts';
import { followWithEyes, lookAround, type Sight } from './bot/perception.ts';
import { applyHit, creditFor, isLost, noDamage, stepDamage, wreck } from './damage.ts';
import { stepGuns } from './gunnery.ts';
import { reach, strike } from './hits.ts';
import { meetGround, service } from './landing.ts';
import { LONGEST_FLIGHT, Projectiles, WEAPON_LIST } from './projectiles.ts';
import type { BattleEvent, Entry, Plane } from './types.ts';

export const TICK_RATE = 120;
export const TICK = 1 / TICK_RATE;
/** Bots decide every so many steps and look around less often still. */
const THINK_EVERY = 6;
const LOOK_EVERY = 30;

export interface WorldSetup {
  seed: number;
  ground: Ground;
  entries: readonly Entry[];
  sight?: Sight;
}

const CLEAR_DAY: Sight = { sun: normalize(vec(), vec(0.45, 0.62, 0.42)), clear: () => 1 };

/** A battle: advances only by `step`, and depends only on its setup and the commands. */
export class World {
  readonly ground: Ground;
  readonly planes: Plane[] = [];
  readonly shots = new Projectiles();
  tick = 0;
  private readonly rng: Rng;
  private readonly sight: Sight;
  private readonly frames = new Map<string, Airframe>();
  private events: BattleEvent[] = [];
  private nextId = 1;
  private readonly report = (e: BattleEvent): void => void this.events.push(e);

  constructor(setup: WorldSetup) {
    this.ground = setup.ground;
    this.sight = setup.sight ?? CLEAR_DAY;
    this.rng = createRng(setup.seed);
    for (const e of setup.entries) this.enter(e);
  }

  get time(): number {
    return this.tick * TICK;
  }

  frame(plane: Plane): Airframe {
    let f = this.frames.get(plane.type);
    if (!f) this.frames.set(plane.type, (f = buildAirframe(AIRCRAFT[plane.type])));
    return f;
  }

  enter(e: Entry): Plane {
    const spec = AIRCRAFT[e.type];
    const flight = createFlight(e.type, e.position, vec(), quat(), spec.mass.fuel);
    fromHeading(flight.attitude, e.heading);
    rotate(flight.velocity, flight.attitude, vec(0, 0, -e.speed));
    const leader = e.leader === undefined ? undefined : this.planes[e.leader];
    // Place beside the leader, in his axes: x right, y up, z behind.
    const slot = leader
      ? unrotate(vec(), leader.flight.attitude, {
          x: e.position.x - leader.flight.position.x,
          y: e.position.y - leader.flight.position.y,
          z: e.position.z - leader.flight.position.z,
        })
      : vec();
    const arms = [...spec.guns, ...spec.turrets];
    const plane: Plane = {
      id: this.nextId++,
      side: e.side,
      type: e.type,
      pilot: e.pilot,
      name: e.name ?? spec.shortName,
      flight,
      command: idleCommand(),
      status: 'flying',
      lost: false,
      grounded: false,
      still: 0,
      damage: noDamage(spec.engine.mounts.length),
      rounds: arms.map((g) => g.rounds),
      cooldown: arms.map(() => this.rng.range(0, 0.06)),
      victories: 0,
      shots: 0,
      hits: 0,
      mind:
        e.pilot === 'bot'
          ? createMind(e.skill ?? 0.5, e.route ?? [], leader?.id ?? 0, slot, this.rng)
          : null,
    };
    this.planes.push(plane);
    if (e.parked) this.park(plane, e.parked.field, e.parked.slot);
    return plane;
  }

  /** Puts an aircraft on its wheels at the end of a strip, engine idling. */
  private park(p: Plane, name: string, slot: number): void {
    const index = this.ground.fields.findIndex((f) => f.name === name);
    const f = this.ground.fields[index];
    if (!f) throw new Error(`no airfield ${name}`);
    const { along, across, from } = parkingPlace(f, slot);
    const { standing, standingPitch } = this.frame(p).gear;
    const s = p.flight;
    const at = fromField(f, along, across);
    set(s.position, at.x, at.y + standing, at.z);
    set(s.velocity, 0, 0, 0);
    fromHeading(s.attitude, f.heading, standingPitch + Math.atan(f.along));
    s.gear = 1;
    s.throttle = 0;
    s.rpm = 900;
    p.grounded = true;
    p.command.gear = true;
    p.command.throttle = 0;
    if (p.mind)
      p.mind.task = { field: index, reversed: false, stage: 'waiting', lane: across, from };
  }

  plane(id: number): Plane | undefined {
    return this.planes.find((p) => p.id === id);
  }

  /** Sets what a player does from the next step on. */
  command(id: number, command: PilotCommand): void {
    const p = this.plane(id);
    if (p && p.pilot === 'player' && p.status === 'flying') Object.assign(p.command, command);
  }

  /** How many aircraft of a side still fly. */
  remaining(side: Side): number {
    return this.planes.filter((p) => p.side === side && p.status === 'flying').length;
  }

  step(): void {
    this.tick++;
    const around: Surroundings = {
      now: this.time,
      planes: this.planes,
      ground: this.ground,
      rng: this.rng,
    };
    for (const p of this.planes) {
      if (p.status === 'gone' || p.status === 'down') continue;
      if (p.status === 'flying') {
        if (p.mind) this.think(p, around);
        stepGuns(p, this.shots, this.rng, this.report, TICK);
        if (p.mind) stepTurrets(p, p.mind, around, this.shots, this.report, TICK);
      }
      const frame = this.frame(p);
      stepControls(p.flight, frame, p.command, TICK);
      stepFlight(p.flight, frame, TICK, this.ground);
      stepDamage(p, this.rng, this.report, TICK);
      this.judge(p);
      this.meetGround(p);
      if (p.still > 0) service(p, this.ground, this.report, TICK);
    }
    this.meetEachOther();
    this.shots.move(TICK);
    this.meetBullets();
  }

  drainEvents(): BattleEvent[] {
    const e = this.events;
    this.events = [];
    return e;
  }

  private think(p: Plane, s: Surroundings): void {
    const mind = p.mind!;
    const turn = this.tick + p.id * 7;
    if (turn % LOOK_EVERY === 0) lookAround(p, mind, this.planes, this.sight, this.rng, s.now);
    if (turn % THINK_EVERY !== 0) return;
    followWithEyes(p, mind, this.planes, this.sight, s.now);
    if (mind.mode === 'home') mind.task ??= headHome(p, this.ground);
    if (useField(p, mind, s, this.frame(p))) return;
    if (AIRCRAFT[p.type].role === 'bomber') flyBomber(p, mind, s);
    else flyFighter(p, mind, s, THINK_EVERY * TICK);
  }

  /** Decides whether an aircraft is lost and whether its pilot jumps. */
  private judge(p: Plane): void {
    const at = p.flight.position;
    const height = at.y - this.ground.height(at.x, at.z);
    const dead = p.flight.pilot <= 0;
    const engines = p.flight.health.engines.some((h) => h > 0.08) && p.flight.fuel > 0;
    if (p.status === 'flying') {
      const hopeless =
        p.mind && !p.grounded && ((!engines && height < 1100) || p.damage.fire > 0.55);
      if (isLost(p) || hopeless || (p.command.bailOut && p.pilot === 'player')) {
        this.lose(p);
        if (p.mind) p.mind.jumpAt = this.time + this.rng.range(0.8, 3.2);
      }
    }
    if (p.status !== 'falling' || dead) return;
    const jump = p.mind ? p.mind.jumpAt > 0 && this.time >= p.mind.jumpAt : p.command.bailOut;
    if (!jump || height < 90) return;
    if (p.mind) p.mind.jumpAt = 0;
    p.command.bailOut = false;
    p.flight.pilot = 0;
    this.report({
      kind: 'bailout',
      plane: p.id,
      at: { ...at },
      velocity: { ...p.flight.velocity },
    });
  }

  /** The aircraft counts as shot down from now on, even while it still falls. */
  private lose(p: Plane): void {
    if (p.status !== 'flying') return;
    p.status = 'falling';
    p.lost = true;
    const by = creditFor(p.damage);
    const winner = this.plane(by);
    if (winner && winner.side !== p.side) winner.victories++;
    p.command.firePrimary = p.command.fireSecondary = false;
    p.command.aim = null;
    p.command.throttle = 0.3;
    this.report({ kind: 'lost', plane: p.id, by, at: { ...p.flight.position } });
  }

  private meetGround(p: Plane): void {
    const contact = meetGround(p, this.ground, this.report, TICK);
    if (contact === 'crash') this.crash(p);
    else if (contact === 'wreck') {
      this.lose(p);
      this.rest(p);
    } else if (p.mind?.task?.stage === 'rolling' && p.still > 2) this.rest(p);
  }

  /** The aircraft stays where it stands and takes no further part. */
  private rest(p: Plane): void {
    p.status = 'down';
    p.flight.rpm = p.flight.power = p.flight.thrust = 0;
  }

  private crash(p: Plane): void {
    const at = p.flight.position;
    this.lose(p);
    at.y = this.ground.height(at.x, at.z);
    p.status = 'gone';
    this.report({
      kind: 'crash',
      plane: p.id,
      at: { ...at },
      water: this.ground.isWater(at.x, at.z),
    });
  }

  private meetEachOther(): void {
    for (let i = 0; i < this.planes.length; i++)
      for (let j = i + 1; j < this.planes.length; j++) {
        const a = this.planes[i]!;
        const b = this.planes[j]!;
        if (a.grounded && b.grounded) continue;
        if (!present(a) || !present(b)) continue;
        const size = (AIRCRAFT[a.type].wing.span + AIRCRAFT[b.type].wing.span) * 0.21;
        if (distance(a.flight.position, b.flight.position) > size) continue;
        for (const [p, other] of [
          [a, b],
          [b, a],
        ] as const) {
          if (p.side !== other.side) p.damage.by[other.id] = (p.damage.by[other.id] ?? 0) + 1;
          wreck(p, this.report);
        }
      }
  }

  private meetBullets(): void {
    const { shots } = this;
    const a = vec();
    const b = vec();
    for (let i = shots.count - 1; i >= 0; i--) {
      const x = shots.x[i]!;
      const y = shots.y[i]!;
      const z = shots.z[i]!;
      if (shots.age[i]! > LONGEST_FLIGHT) {
        shots.remove(i);
        continue;
      }
      if (y < 1200 && y < this.ground.height(x, z)) {
        this.report({
          kind: 'splash',
          at: { x, y: this.ground.height(x, z), z },
          water: this.ground.isWater(x, z),
          weapon: WEAPON_LIST[shots.weapon[i]!]!,
        });
        shots.remove(i);
        continue;
      }
      for (const p of this.planes) {
        if (p.status === 'gone' || p.id === shots.owner[i]) continue;
        const at = p.flight.position;
        const size = reach(AIRCRAFT[p.type]) + 8;
        if (Math.abs(x - at.x) > size || Math.abs(y - at.y) > size || Math.abs(z - at.z) > size)
          continue;
        if (this.hit(p, i, a, b)) {
          shots.remove(i);
          break;
        }
      }
    }
  }

  /** Tests one bullet against one aircraft, both moving during the step. */
  private hit(p: Plane, i: number, a: Vec3, b: Vec3): boolean {
    const { shots } = this;
    const { position, velocity, attitude } = p.flight;
    set(
      a,
      shots.px[i]! - position.x + velocity.x * TICK,
      shots.py[i]! - position.y + velocity.y * TICK,
      shots.pz[i]! - position.z + velocity.z * TICK,
    );
    set(b, shots.x[i]! - position.x, shots.y[i]! - position.y, shots.z[i]! - position.z);
    unrotate(a, attitude, a);
    unrotate(b, attitude, b);
    const weapon = WEAPON_LIST[shots.weapon[i]!]!;
    const w = WEAPONS[weapon];
    const depth = w.explosive ? 0.7 : -Math.log(1 - this.rng.next() * 0.98) * 1.9;
    const hit = strike(AIRCRAFT[p.type], p.flight.health, a, b, depth);
    if (!hit) return false;
    const speed = Math.sqrt(
      (shots.vx[i]! - velocity.x) ** 2 +
        (shots.vy[i]! - velocity.y) ** 2 +
        (shots.vz[i]! - velocity.z) ** 2,
    );
    const energy = Math.min(1.2, (speed / w.muzzleSpeed) ** 2);
    const path = normalize(a, set(a, b.x - a.x, b.y - a.y, b.z - a.z));
    const owner = this.plane(shots.owner[i]!);
    // Friendly fire hurts, but wins nothing.
    if (owner) owner.hits++;
    applyHit(p, hit, weapon, owner?.id ?? 0, energy, dot(path, FORWARD), this.rng, this.report);
    const where = rotate(vec(), attitude, hit.at);
    this.report({
      kind: 'hit',
      plane: p.id,
      by: owner?.id ?? 0,
      weapon,
      module: hit.module,
      at: { x: where.x + position.x, y: where.y + position.y, z: where.z + position.z },
    });
    return true;
  }
}

const FORWARD = vec(0, 0, -1);
const present = (p: Plane): boolean => p.status === 'flying' || p.status === 'falling';
