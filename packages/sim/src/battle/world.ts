import { AIRCRAFT, BOMBS, TARGETS, WEAPONS, type BlastSpec, type Side } from '@df3d/aircraft';
import {
  createRng,
  distance,
  dot,
  fromHeading,
  normalize,
  quat,
  rotate,
  set,
  sub,
  unrotate,
  vec,
  type Rng,
  type Vec3,
} from '@df3d/shared';
import { fromField, type Ground } from '@df3d/world';
import {
  buildAirframe,
  createFlight,
  idling,
  idleCommand,
  stepControls,
  stepFlight,
  type Airframe,
  type FlightState,
  type PilotCommand,
} from '../flight/index.ts';
import { glideDown, headHome, leaveFrom, parkingPlace, useField } from './bot/airfield.ts';
import { flyAttack } from './bot/attack.ts';
import { flyBomber, stepTurrets } from './bot/bomber.ts';
import { flyFighter, tremble, type Surroundings } from './bot/fighter.ts';
import { createGunner, createMind, takeOrders, type Orders } from './bot/mind.ts';
import { followWithEyes, lookAround, type Sight } from './bot/perception.ts';
import { dread, flee } from './bot/flee.ts';
import { nearEdge } from './bot/safety.ts';
import { warningFor } from './warning.ts';
import { burdenOf, burstHeight, dropBomb, fall, loadOf, specialFor, type Bomb } from './bombs.ts';
import { Bursts } from './bursts.ts';
import { Arsenal } from './arsenal.ts';
import { carry, hasDeck, Sea } from './decks.ts';
import {
  applyBlast,
  applyHit,
  creditFor,
  cutBy,
  isLost,
  noDamage,
  stepDamage,
  wreck,
} from './damage.ts';
import { cableAcross, stepFlak, type FlakScene, type Shell } from './flak.ts';
import { formationPlace } from './formation.ts';
import { stepGuns } from './gunnery.ts';
import { reach, strike } from './hits.ts';
import type { Missile } from './missiles.ts';
import { sensorsFor } from './sensors.ts';
import { homeField, mayJump, meetGround, running, service } from './landing.ts';
import { LONGEST_FLIGHT, Projectiles, WEAPON_LIST } from './projectiles.ts';
import { plunge, runIntoShips, survives, torpedoOf } from './torpedo.ts';
import {
  enterThing,
  FIRST_THING,
  gapToThing,
  inThing,
  moveThing,
  placeThing,
  thingReach,
  type Placement,
  type Thing,
} from './things.ts';
import { TEAM, type BattleEvent, type Entry, type Plane } from './types.ts';

export const TICK_RATE = 120;
export const TICK = 1 / TICK_RATE;
/** Bots decide every so many steps, instruments too; bots look around less often still. */
const THINK_EVERY = 6;
const LOOK_EVERY = 30;

export interface WorldSetup {
  seed: number;
  ground: Ground;
  entries: readonly Entry[];
  things?: readonly Placement[];
  sight?: Sight;
}

/** What a gunner behind a player can do. */
const GUNNER = 0.6;
/** No railway of a map climbs higher (m). */
const HILLS = 400;
/** Seconds after which an aircraft that has landed on a ship is taken below. */
const LIFT = 9;
/** Aircraft suffer this share of the damage of an explosion; they are light and move with it. */
const BLAST_ON_PLANES = 0.25;

const CLEAR_DAY: Sight = { sun: normalize(vec(), vec(0.45, 0.62, 0.42)), clear: () => 1 };

/** An aircraft as it comes from the works. */
export function newPlane(
  id: number,
  e: Pick<Entry, 'side' | 'team' | 'type' | 'pilot' | 'name' | 'group'>,
  flight: FlightState,
): Plane {
  const spec = AIRCRAFT[e.type];
  const arms = [...spec.guns, ...spec.turrets];
  return {
    id,
    side: e.side,
    team: e.team ?? TEAM[e.side],
    type: e.type,
    pilot: e.pilot,
    name: e.name ?? spec.shortName,
    group: e.group ?? '',
    flight,
    command: idleCommand(),
    status: 'flying',
    lost: false,
    jumped: false,
    grounded: false,
    still: 0,
    damage: noDamage(spec.engine.mounts.length),
    rounds: arms.map((g) => g.rounds),
    cooldown: arms.map(() => 0),
    bombs: 0,
    load: 0,
    bombPause: 0,
    special: null,
    sensors: sensorsFor(spec),
    unarmed: false,
    victories: 0,
    destroyed: 0,
    shots: 0,
    hits: 0,
    mind: null,
    gunner: null,
  };
}

/** A battle: advances only by `step`, and depends only on its setup and the commands. */
export class World {
  readonly ground: Ground;
  readonly planes: Plane[] = [];
  readonly things: Thing[] = [];
  readonly shots = new Projectiles();
  readonly bombs: Bomb[] = [];
  /** Nuclear explosions, their waves and clouds. */
  readonly bursts: Bursts;
  /** Guided missiles, decoys and the instruments that go with them. */
  private readonly arsenal: Arsenal;
  private readonly shells: Shell[] = [];
  tick = 0;
  private readonly rng: Rng;
  private readonly sight: Sight;
  private readonly frames = new Map<string, Airframe>();
  private events: BattleEvent[] = [];
  private nextId = 1;
  private nextBomb = 1;
  /** Things that fly or hang in the air, and the height over which there is nothing else to hit. */
  private readonly aloft: Thing[] = [];
  private roof = 0;
  private readonly flak: FlakScene;
  private readonly report = (e: BattleEvent): void => void this.events.push(e);
  /** The ground once more, when there are ships to land on. */
  private readonly sea: Sea | null;

  constructor(setup: WorldSetup) {
    this.sea = setup.things?.some((t) => hasDeck(t.kind)) ? new Sea(setup.ground) : null;
    this.ground = this.sea ?? setup.ground;
    this.sight = { ...(setup.sight ?? CLEAR_DAY), ground: this.ground };
    this.rng = createRng(setup.seed);
    this.flak = {
      now: 0,
      planes: this.planes,
      ground: this.ground,
      sight: this.sight,
      shots: this.shots,
      shells: this.shells,
      rng: this.rng,
      report: this.report,
    };
    const { planes, ground, sight, rng, report } = this;
    this.arsenal = new Arsenal({ planes, ground, sight, rng, report, present });
    this.bursts = new Bursts({ rng, report, hurt: (t, amount, by) => this.hurt(t, amount, by) });
    for (const p of setup.things ?? []) this.place(p);
    for (const e of setup.entries) this.enter(e);
  }

  get missiles(): Missile[] {
    return this.arsenal.missiles;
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
    let slot = vec();
    if (leader && e.parked) slot = formationPlace(e.parked.slot, spec.role === 'bomber');
    else if (leader)
      unrotate(slot, leader.flight.attitude, sub(slot, e.position, leader.flight.position));
    const plane = newPlane(this.nextId++, e, flight);
    plane.cooldown = plane.cooldown.map(() => this.rng.range(0, 0.06));
    plane.special = specialFor(e.type, e.special);
    plane.load = e.bombs || plane.special ? (loadOf(plane)?.places.length ?? 0) : 0;
    if (e.pilot === 'bot')
      plane.mind = createMind(e.skill ?? 0.5, e.route ?? [], leader?.id ?? 0, slot, this.rng);
    else if (spec.turrets.length > 0) plane.gunner = createGunner(e.skill ?? GUNNER);
    plane.bombs = plane.load;
    plane.unarmed = e.unarmed ?? false;
    plane.sensors = sensorsFor(spec, plane.unarmed);
    if (plane.mind) {
      plane.mind.leaves = e.leaves ?? false;
      plane.mind.afar = e.afar ?? false;
      plane.mind.prefer = e.prefer ?? null;
      // Strike aircraft leave fighters to those who are made to fight them.
      plane.mind.only =
        e.only ?? (spec.role === 'diveBomber' || spec.role === 'torpedoBomber' ? 'bomber' : null);
      if (e.orders) this.order(plane, e.orders);
    }
    plane.flight.burden = burdenOf(plane);
    this.planes.push(plane);
    if (e.parked) this.park(plane, e.parked.field, e.parked.slot);
    return plane;
  }

  /** Sends a bot against something else. */
  order(p: Plane, o: Orders): void {
    if (p.mind) p.mind.attack = takeOrders(o, p.mind.skill, this.rng);
  }

  /** Takes an aircraft that has left the battlefield out of the battle, without a loss. */
  retire(p: Plane): void {
    if (p.status !== 'flying') return;
    p.status = 'gone';
    this.report({ kind: 'left', plane: p.id });
  }

  /** The same for a whole formation. */
  private retireAll(leader: Plane): void {
    if (leader.status !== 'flying') return;
    this.retire(leader);
    for (const o of this.planes)
      if (o.mind?.leader === leader.id && o.mind.mode === 'cruise') this.retireAll(o);
  }

  /** Somebody else takes the controls during the flight: a player, or a bot of this skill. */
  handOver(p: Plane, to: 'player' | 'bot', skill = 0.5, route: readonly Vec3[] = []): void {
    if (p.pilot === to) return;
    p.pilot = to;
    p.command.bailOut = p.command.dropBomb = false;
    p.command.firePrimary = p.command.fireSecondary = false;
    p.command.launch = p.command.cycle = p.command.decoy = false;
    // What the last pilot has left out would slow the aircraft down for good.
    if (!p.grounded) p.command.brakes = p.command.gear = p.command.flaps = p.command.boost = false;
    p.mind = to === 'bot' ? createMind(skill, route, 0, vec(), this.rng) : null;
    const { role, turrets } = AIRCRAFT[p.type];
    p.gunner = to === 'player' && turrets.length > 0 ? createGunner(GUNNER) : null;
    if (p.mind && (role === 'diveBomber' || role === 'torpedoBomber')) p.mind.only = 'bomber';
    if (!p.mind || !p.grounded || p.status !== 'flying') return;
    p.mind.task = leaveFrom(p, this.ground, this.time);
    // Nobody finds a way out of a meadow.
    if (!p.mind.task) this.retire(p);
  }

  /**
   * Forgets an aircraft that is out of the battle. Only some seconds after its end, when no bot
   * thinks of it any more.
   */
  clearAway(p: Plane): void {
    if (p.status !== 'gone' && p.status !== 'down') return;
    const i = this.planes.indexOf(p);
    if (i >= 0) this.planes.splice(i, 1);
  }

  /** Stops everything of a group where it is, like the wagons behind a dead locomotive. */
  halt(group: string): void {
    for (const t of this.things) {
      if (t.group !== group) continue;
      t.speed = 0;
      set(t.velocity, 0, 0, 0);
    }
  }

  /** Adds something on the ground, at sea or in the air. */
  place(p: Placement): Thing {
    const t = placeThing(FIRST_THING + this.things.length, p, this.ground);
    this.things.push(t);
    if (hasDeck(t.kind)) {
      if (!this.sea) throw new Error('a ship with a deck has to be there from the beginning');
      this.sea.launch(t);
    }
    if (TARGETS[t.kind].on === 'air') this.aloft.push(t);
    else this.roof = Math.max(this.roof, (t.track ? HILLS : t.position.y) + thingReach(t.kind) + 8);
    return t;
  }

  thing(id: number): Thing | undefined {
    return id >= FIRST_THING ? this.things[id - FIRST_THING] : undefined;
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
    set(s.velocity, f.deck?.velocity.x ?? 0, 0, f.deck?.velocity.z ?? 0);
    fromHeading(s.attitude, f.heading, standingPitch + Math.atan(f.along));
    s.gear = 1;
    s.throttle = 0;
    s.rpm = idling(AIRCRAFT[p.type]);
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
    const { planes, ground, rng, things, missiles, sight } = this;
    const around: Surroundings = { now: this.time, planes, ground, rng, things, missiles, sight };
    if (this.tick % THINK_EVERY === 0) this.arsenal.sense(THINK_EVERY * TICK);
    for (const p of this.planes) {
      if (p.status === 'down' && this.sea) this.stow(p);
      if (p.status === 'gone' || p.status === 'down') continue;
      if (p.status === 'flying') {
        if (p.mind) this.think(p, around);
        stepGuns(p, this.shots, this.rng, this.report, TICK);
        const { gunner } = p;
        if (gunner && (this.tick + p.id * 7) % LOOK_EVERY === 0)
          lookAround(p, gunner, this.planes, this.sight, this.rng, this.time);
        const watch = p.mind ?? gunner;
        if (watch) stepTurrets(p, watch, around, this.shots, this.report, TICK);
        this.release(p);
        if (p.sensors) this.arsenal.arm(p, TICK);
      }
      const frame = this.frame(p);
      stepControls(p.flight, frame, p.command, TICK);
      stepFlight(p.flight, frame, TICK, this.ground);
      stepDamage(p, this.rng, this.report, TICK);
      this.judge(p);
      this.meetGround(p);
      if (p.still > 0) service(p, this.ground, this.report, TICK);
    }
    this.stepThings();
    this.sea?.sail();
    this.stepBombs();
    this.bursts.step(this.planes, this.things, TICK);
    this.arsenal.step(this.tick, TICK);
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
    if (turn % LOOK_EVERY === 0) {
      lookAround(p, mind, this.planes, this.sight, this.rng, s.now);
      dread(p, mind, warningFor(p, this.bombs, this.bursts.list, this.ground));
    }
    if (turn % THINK_EVERY !== 0) return;
    followWithEyes(p, mind, this.planes, this.sight, s.now);
    if (!mayJump(p) && !running(p)) return glideDown(p, mind, s, this.frame(p));
    if (flee(p, mind, s)) return;
    if (mind.mode === 'home') {
      if (!mind.afar) mind.task ??= headHome(p, this.ground);
      // Those without an airfield here fly on beyond the edge of the map.
      if (!mind.task && nearEdge(this.ground, p.flight.position)) return this.retire(p);
    }
    if (useField(p, mind, s, this.frame(p))) return;
    tremble(mind, this.rng, THINK_EVERY * TICK);
    if (flyAttack(p, mind, s)) return;
    if (AIRCRAFT[p.type].role === 'bomber') flyBomber(p, mind, s);
    else flyFighter(p, mind, s);
    if (mind.leaves && mind.mode === 'cruise' && mind.leg >= mind.route.length) this.retireAll(p);
  }

  /** Decides whether an aircraft is lost and whether its pilot jumps. */
  private judge(p: Plane): void {
    const at = p.flight.position;
    const height = at.y - this.ground.height(at.x, at.z);
    const dead = p.flight.pilot <= 0;
    const chute = mayJump(p);
    if (p.status === 'flying') {
      // Whoever cannot jump glides on and hopes for a meadow.
      const leaves = chute && !running(p) && height < 1100;
      const hopeless = p.mind && !p.grounded && (leaves || p.damage.fire > 0.55);
      if (isLost(p) || hopeless || (chute && p.command.bailOut && p.pilot === 'player')) {
        this.lose(p);
        if (p.mind) p.mind.jumpAt = this.time + this.rng.range(0.8, 3.2);
      }
    }
    if (p.status !== 'falling' || dead || !chute) return;
    const jump = p.mind ? p.mind.jumpAt > 0 && this.time >= p.mind.jumpAt : p.command.bailOut;
    if (!jump || height < 90) return;
    if (p.mind) p.mind.jumpAt = 0;
    p.command.bailOut = false;
    p.jumped = true;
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
    if (winner && winner.team !== p.team) winner.victories++;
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
    } else if (p.mind && p.still > 2) {
      const home = !mayJump(p) && !running(p) && homeField(p, this.ground) !== null;
      if (home || p.mind.task?.stage === 'rolling') this.rest(p);
    }
  }

  /** An aircraft that has landed on a ship stays there until it is taken below. */
  private stow(p: Plane): void {
    const { x, z } = p.flight.position;
    if (carry(p, this.ground, TICK)) p.still += TICK;
    // Without a deck it goes down with the ship.
    else if (this.ground.isWater(x, z)) p.still = Infinity;
    if (p.still > LIFT) p.status = 'gone';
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
        // On the ground they keep out of each other's way, and whoever lands beside somebody of the
        // own side does not take him along either.
        const standing = Number(a.grounded) + Number(b.grounded);
        if (standing === 2 || (standing === 1 && a.team === b.team)) continue;
        if (!present(a) || !present(b)) continue;
        const size = (AIRCRAFT[a.type].wing.span + AIRCRAFT[b.type].wing.span) * 0.21;
        if (distance(a.flight.position, b.flight.position) > size) continue;
        for (const [p, other] of [
          [a, b],
          [b, a],
        ] as const) {
          if (p.team !== other.team) p.damage.by[other.id] = (p.damage.by[other.id] ?? 0) + 1;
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
      if (this.things.length > 0 && this.hitThing(i, a, b)) {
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

  /** Lets a bomb go while the pilot holds the button. */
  private release(p: Plane): void {
    p.bombPause = Math.max(0, p.bombPause - TICK);
    if (!p.command.dropBomb || p.bombPause > 0 || p.grounded) return;
    const bomb = dropBomb(p, this.nextBomb, this.ground);
    if (!bomb) return;
    this.nextBomb++;
    this.bombs.push(bomb);
    p.bombPause = loadOf(p)!.every;
    p.flight.burden = burdenOf(p);
    this.report({ kind: 'bomb', plane: p.id, at: { ...bomb.at }, kt: bomb.kt });
  }

  private stepThings(): void {
    this.flak.now = this.time;
    for (const t of this.things) {
      if (t.status === 'destroyed' || t.status === 'away') continue;
      if (moveThing(t, this.ground, TICK)) this.goUp(t);
      else if (t.status !== 'whole' && t.status !== 'falling')
        this.report({ kind: 'away', thing: t.id });
      if (t.status !== 'whole') continue;
      if (t.crews.length > 0) stepFlak(t, this.flak, TICK);
      if (TARGETS[t.kind].tethered) this.cable(t);
    }
    for (let i = this.shells.length - 1; i >= 0; i--) {
      const s = this.shells[i]!;
      if (s.due > this.time) continue;
      this.shells.splice(i, 1);
      this.explode(s.at, s.blast, s.by, 'flak');
    }
  }

  private cable(t: Thing): void {
    for (const p of this.planes) {
      if (p.status !== 'flying') continue;
      const speed = Math.hypot(p.flight.velocity.x, p.flight.velocity.z);
      const x = cableAcross(p, t, AIRCRAFT[p.type].wing.span / 2, (speed * TICK) / 2);
      if (x === null) continue;
      cutBy(p, x, this.report);
      // The balloon breaks loose and is gone as well.
      t.status = 'away';
      this.report({ kind: 'away', thing: t.id });
      return;
    }
  }

  private stepBombs(): void {
    const a = vec();
    const b = vec();
    for (let i = this.bombs.length - 1; i >= 0; i--) {
      const m = this.bombs[i]!;
      m.age += TICK;
      if (m.run >= 0) {
        const end = runIntoShips(m, this.things, this.ground, TICK);
        if (end !== 'runs') this.bombs.splice(i, 1);
        if (end === 'hits') this.explode(m.at, BOMBS[m.kind].blast, m.by, 'bomb');
        continue;
      }
      if (m.landed) m.delay -= TICK;
      else {
        const { x, y, z } = m.at;
        fall(m.kind, m.at, m.velocity, TICK, m.age);
        for (const t of this.things) {
          if (t.status !== 'whole' && t.status !== 'falling') continue;
          const r = thingReach(t.kind) + 4;
          if (Math.abs(x - t.position.x) > r || Math.abs(z - t.position.z) > r) continue;
          inThing(a, t, x, y, z);
          inThing(b, t, m.at.x, m.at.y, m.at.z);
          const k = enterThing(t.kind, a, b);
          if (k < 0) continue;
          set(m.at, x + (m.at.x - x) * k, y + (m.at.y - y) * k, z + (m.at.z - z) * k);
          m.landed = true;
          break;
        }
        const h = this.ground.height(m.at.x, m.at.z);
        if (m.kt > 0 && m.at.y <= h + burstHeight(m.kind)) m.landed = true;
        if (m.at.y <= h) {
          m.at.y = h;
          m.landed = true;
        }
        if (m.landed && torpedoOf(m.kind)) {
          // On a deck or on a beach it only breaks up: it needs water to arm itself.
          const wet = this.ground.isWater(m.at.x, m.at.z) && m.at.y <= h;
          const runs = wet && survives(m.kind, m.velocity);
          this.report({ kind: 'plunge', by: m.by, runs, at: { ...m.at } });
          m.landed = false;
          if (runs) plunge(m);
          else this.bombs.splice(i, 1);
          continue;
        }
      }
      if (!m.landed || m.delay > 0) continue;
      this.bombs.splice(i, 1);
      if (m.kt > 0) this.bursts.light(m, this.ground);
      else this.explode(m.at, BOMBS[m.kind].blast, m.by, 'bomb');
    }
  }

  /** An explosion hurts everything around it; what goes up with it may set off more. */
  private explode(at: Vec3, blast: BlastSpec, by: number, cause: 'bomb' | 'flak' | 'thing'): void {
    const h = this.ground.height(at.x, at.z);
    const surface = at.y > h + 8 ? 'air' : this.ground.isWater(at.x, at.z) ? 'water' : 'land';
    this.report({ kind: 'blast', cause, at: { ...at }, radius: blast.radius, surface });
    const strength = (gap: number): number =>
      gap < blast.radius ? blast.damage * (1 - gap / blast.radius) ** 2 : 0;
    for (const p of this.planes) {
      if (p.status !== 'flying' && p.status !== 'falling') continue;
      const amount = strength(Math.max(0, distance(at, p.flight.position) - 2)) * BLAST_ON_PLANES;
      if (amount > 0.2) applyBlast(p, amount, by, this.rng, this.report);
    }
    const local = vec();
    for (const t of this.things) {
      if (t.status !== 'whole' && t.status !== 'falling') continue;
      const { x, y, z } = t.position;
      const far = blast.radius + thingReach(t.kind);
      if (Math.abs(at.x - x) > far || Math.abs(at.z - z) > far || Math.abs(at.y - y) > far)
        continue;
      const gap = gapToThing(t.kind, inThing(local, t, at.x, at.y, at.z));
      this.hurt(t, strength(gap) * TARGETS[t.kind].takes.blast, by);
    }
  }

  private hurt(t: Thing, amount: number, by: number): void {
    if (amount <= 0 || t.status !== 'whole') {
      if (amount > 0 && t.status === 'falling') this.goUp(t);
      return;
    }
    t.damage += amount;
    t.by[by] = (t.by[by] ?? 0) + amount;
    const spec = TARGETS[t.kind];
    if (t.damage < spec.toughness) return;
    const winner = creditFor({ by: t.by });
    const plane = this.plane(winner);
    if (plane && plane.team !== t.team) plane.destroyed++;
    t.since = this.time;
    this.report({ kind: 'destroyed', thing: t.id, by: winner, at: { ...t.position } });
    // Something that flies may only lose its way, and goes up when it hits the ground.
    if (spec.on === 'air' && !spec.tethered && this.rng.next() < 0.4) {
      t.status = 'falling';
      return;
    }
    this.goUp(t);
  }

  /** The end of a thing, with an explosion if there was something in it. */
  private goUp(t: Thing): void {
    t.status = 'destroyed';
    t.speed = 0;
    const { blast } = TARGETS[t.kind];
    if (blast) this.explode({ ...t.position }, blast, creditFor({ by: t.by }), 'thing');
    set(t.velocity, 0, 0, 0);
  }

  /** Tests one bullet against the things around it. */
  private hitThing(i: number, a: Vec3, b: Vec3): boolean {
    const { shots } = this;
    const x = shots.x[i]!;
    const y = shots.y[i]!;
    const z = shots.z[i]!;
    for (const t of y > this.roof ? this.aloft : this.things) {
      if (t.status !== 'whole' || t.id === shots.owner[i]) continue;
      const { x: tx, y: ty, z: tz } = t.position;
      const r = thingReach(t.kind) + 8;
      if (Math.abs(x - tx) > r || Math.abs(z - tz) > r || Math.abs(y - ty) > r) continue;
      inThing(a, t, shots.px[i]!, shots.py[i]!, shots.pz[i]!);
      inThing(b, t, x, y, z);
      if (enterThing(t.kind, a, b) < 0) continue;
      const weapon = WEAPON_LIST[shots.weapon[i]!]!;
      const w = WEAPONS[weapon];
      const speed = Math.hypot(shots.vx[i]!, shots.vy[i]!, shots.vz[i]!);
      const energy = Math.min(1.2, (speed / w.muzzleSpeed) ** 2);
      const { takes } = TARGETS[t.kind];
      const owner = this.plane(shots.owner[i]!);
      if (owner) owner.hits++;
      this.report({ kind: 'strike', thing: t.id, by: owner?.id ?? 0, weapon, at: { x, y, z } });
      const share = w.explosive ? takes.shell * (0.6 + 0.4 * energy) : takes.bullet * energy;
      this.hurt(t, w.damage * share, owner?.id ?? 0);
      return true;
    }
    return false;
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
    const depth = w.explosive ? 0.7 : -Math.log(1 - this.rng.next() * 0.98) * 3.2;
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
