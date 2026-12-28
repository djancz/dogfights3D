import { AIRCRAFT } from '@df3d/aircraft';
import {
  addScaled,
  copy,
  copyQuat,
  integrateRotation,
  length,
  lerpVec,
  multiply,
  normalizeQuat,
  quat,
  rotate,
  set,
  slerp,
  sub,
  vec,
  type Quat,
  type Vec3,
} from '@df3d/shared';
import {
  buildAirframe,
  burstHeight,
  carry,
  createFlight,
  faded,
  fall,
  hasDeck,
  idleCommand,
  LONGEST_FLIGHT,
  moveThing,
  stepMissile,
  newPlane,
  placeThing,
  plunge,
  Projectiles,
  runOn,
  Sea,
  specialFor,
  spread,
  stepControls,
  stepFlight,
  stepGuns,
  TICK,
  torpedoOf,
  WEAPON_LIST,
  type Airframe,
  type BattleEvent,
  type Bomb,
  type Burst,
  type Missile,
  type FlightState,
  type PilotCommand,
  type Plane,
  type Thing,
} from '@df3d/sim';
import { createRng } from '@df3d/shared';
import { GRAVITY, type Ground } from '@df3d/world';
import { readCommands, writeCommands, type TimedCommand } from './command.ts';
import { dress, readSnapshot, type Seen, type Self, type Snapshot } from './snapshot.ts';

/** An aircraft as it is drawn: between two steps, and with corrections spread over a moment. */
export interface Track {
  plane: Plane;
  position: Vec3;
  attitude: Quat;
}

interface Tracked extends Track {
  before: { position: Vec3; attitude: Quat };
  /** What is left of the last correction: where it was drawn, seen from where it should be. */
  offset: Vec3;
  twist: Quat;
}

/** The first commands are sent for so many steps ahead of the first snapshot. */
const FIRST_LEAD = 14;
/** The newest command should reach the server so many steps before its time, at the least. */
const SLACK = 3;
/** Snapshots that are looked at to set the clock. */
const WINDOW = 20;
/** Out of step by more than this the clock is not adjusted but set. */
const JUMP = 30;
/** Never farther ahead of the server than this: beyond it nobody can predict anything. */
const LONGEST_LEAD = 90;
/** Without news for so many steps the copy stands still: it would only make things up. */
const LOST = 240;
/** Corrections fade with this time (s); beyond this distance (m) an aircraft is simply moved. */
const FADE = 0.06;
const MOVED = 60;
/** Seconds of one stride when others are brought up to date. */
const STRIDE = 4 * TICK;

const up = vec();

/** Flies on with the present load and rate of turn: good for a few tenths of a second. */
export function coast(s: FlightState, dt: number): void {
  rotate(up, s.attitude, set(up, 0, s.load * GRAVITY, 0));
  up.y -= GRAVITY;
  addScaled(s.velocity, s.velocity, up, dt);
  addScaled(s.position, s.position, s.velocity, dt);
  integrateRotation(s.attitude, s.rate, dt);
}

/**
 * The side of a player: a copy of the battle that runs ahead of the server by the time a command
 * needs to get there. The own aircraft is flown on with the real flight model, the others keep
 * their load and turn. So everybody sees the others where they will be when his shots count.
 */
export class Mirror {
  ground: Ground;
  /** The ground once more, when there are ships to land on. */
  private sea: Sea | null = null;
  readonly planes: Plane[] = [];
  readonly things: Thing[] = [];
  bombs: Bomb[] = [];
  missiles: Missile[] = [];
  readonly bursts: Burst[] = [];
  readonly shots = new Projectiles();
  /** The step the copy is at; −1 = nothing has arrived yet. */
  tick = -1;
  /** The aircraft of the player, or the last one. */
  own = 0;
  /** Step of the newest snapshot, and the size (m) of the last correction of the own aircraft. */
  latest = -1;
  correction = 0;
  /** How often the player was given the controls of an aircraft, and where its throttle stood then. */
  taken = 0;
  handed = 0;
  private flies = false;
  private readonly tracks = new Map<number, Tracked>();
  private readonly history: TimedCommand[] = [];
  private slacks: number[] = [];
  /** Step of the newest command that has reached the server, and the step the clock was last set to. */
  private arrived = -1;
  private since = 0;
  private outbox: TimedCommand[] = [];
  private command: PilotCommand = idleCommand();
  private events: BattleEvent[] = [];
  private readonly frames = new Map<string, Airframe>();
  /** Only for the spread of bullets that are drawn; the server knows where they really go. */
  private readonly rng = createRng(1);

  constructor(ground: Ground) {
    this.ground = ground;
  }

  /** How much faster or slower than real time the copy should run to keep in step. */
  get pace(): number {
    if (this.slacks.length === 0) return 1;
    const late = SLACK - Math.min(...this.slacks);
    // Being late hurts, being early only costs a little precision.
    return late > 0 ? 1 + Math.min(0.08, late * 0.012) : 1 + Math.max(-0.03, (late + 2) * 0.004);
  }

  /** The controls of the player are his: the aircraft flies and no bot sits in it. */
  get flying(): boolean {
    return this.flies;
  }

  /** Nothing has come from the server for so long that the copy stands still. */
  get cut(): boolean {
    return this.tick - this.latest > LOST;
  }

  plane(id: number): Plane | undefined {
    return this.tracks.get(id)?.plane;
  }

  tracked(): readonly Track[] {
    return [...this.tracks.values()];
  }

  receive(bytes: Uint8Array): void {
    const s = readSnapshot(bytes);
    if (s.tick <= this.latest) return;
    this.latest = s.tick;
    this.setClock(s);
    this.takeThings(s);
    const flew = this.flies && this.own === s.own;
    this.own = s.own;
    const present = new Set(s.planes.map((p) => p.id));
    if (s.self) present.add(s.self.id);
    for (const i of s.intros) {
      const known = this.tracks.get(i.id)?.plane;
      const name = i.name || AIRCRAFT[i.type].shortName;
      const pilot = i.player ? 'player' : 'bot';
      if (known) Object.assign(known, { name, pilot, group: i.group });
      else {
        const flight = createFlight(i.type, vec(), vec(), quat(), AIRCRAFT[i.type].mass.fuel);
        const { special: weapon, ...rest } = i;
        const plane = newPlane(i.id, { ...rest, name, pilot }, flight);
        plane.special = specialFor(i.type, weapon && { weapon, kt: 0 });
        this.track(plane);
      }
    }
    for (const id of this.tracks.keys()) if (!present.has(id)) this.tracks.delete(id);
    this.planes.splice(0, this.planes.length, ...[...this.tracks.values()].map((t) => t.plane));
    for (const o of s.planes) this.follow(o, s.tick);
    this.flies = s.self !== null;
    if (s.self && !flew) {
      this.taken++;
      this.handed = s.self.flight.throttle;
    }
    if (s.self) this.correct(s.self, s.tick);
    this.takeBombs(s);
    this.takeMissiles(s);
    this.takeBursts(s);
    for (const e of s.events) this.happen(e);
  }

  /** One step of 1/120 s with the controls as the player holds them. */
  step(command: PilotCommand): void {
    if (this.tick < 0 || this.cut) return;
    this.tick++;
    // Commands leave sixty times a second, and the copy flies with exactly what is sent.
    if (this.tick % 2 === 0 || this.history.length === 0) {
      const sent = readCommands(writeCommands([{ tick: this.tick, command }]))[0]!;
      this.command = sent.command;
      this.outbox.push(sent);
      this.history.push(sent);
    }
    const report = (e: BattleEvent): void => void this.events.push(e);
    for (const t of this.tracks.values()) {
      const p = t.plane;
      copy(t.before.position, p.flight.position);
      copyQuat(t.before.attitude, p.flight.attitude);
      if (p.status === 'down') carry(p, this.ground, TICK);
      if (p.status === 'gone' || p.status === 'down') continue;
      if (p.id === this.own && this.flies) {
        Object.assign(p.command, this.command);
        this.fly(p, this.command);
      } else coast(p.flight, TICK);
      if (p.status === 'flying') stepGuns(p, this.shots, this.rng, report, TICK);
      const k = Math.exp(-TICK / FADE);
      set(t.offset, t.offset.x * k, t.offset.y * k, t.offset.z * k);
      slerp(t.twist, STILL, t.twist, k);
    }
    for (const t of this.things) moveThing(t, this.ground, TICK);
    this.sea?.sail();
    for (const b of this.bombs) this.drop(b, TICK);
    for (const m of this.missiles) this.pursue(m, TICK);
    for (const b of this.bursts) runWave(b, TICK);
    this.shots.move(TICK);
    this.land();
  }

  /** Works out where everything is drawn, `t` (0…1) of the way from the last step to this one. */
  look(t: number): void {
    for (const v of this.tracks.values()) {
      lerpVec(v.position, v.before.position, v.plane.flight.position, t);
      addScaled(v.position, v.position, v.offset, 1);
      slerp(v.attitude, v.before.attitude, v.plane.flight.attitude, t);
      normalizeQuat(v.attitude, multiply(v.attitude, v.twist, v.attitude));
    }
  }

  /** What has to be sent to the server; null = nothing new. */
  takeCommands(): Uint8Array | null {
    if (this.outbox.length === 0) return null;
    // After a long pause only the end of it matters.
    const list = this.outbox.slice(-16);
    this.outbox = [];
    return writeCommands(list);
  }

  drainEvents(): BattleEvent[] {
    const e = this.events;
    this.events = [];
    return e;
  }

  private track(plane: Plane): void {
    this.tracks.set(plane.id, {
      plane,
      position: vec(),
      attitude: quat(),
      before: { position: vec(), attitude: quat() },
      offset: vec(),
      twist: quat(),
    });
  }

  private setClock(s: Snapshot): void {
    if (this.tick < 0) return this.jump(s.tick + FIRST_LEAD);
    if (s.slack !== null) {
      // Only commands that have just arrived tell anything, and none from before the clock was set.
      const newest = s.tick + s.slack;
      if (newest > this.arrived && newest >= this.since) {
        this.slacks.push(s.slack);
        if (this.slacks.length > WINDOW) this.slacks.shift();
      }
      this.arrived = newest;
    }
    const late = this.slacks.length > 0 ? SLACK - Math.min(...this.slacks) : 0;
    const lead = this.tick - s.tick;
    // A page that slept, or one that was asleep on the other side.
    if (lead < 0 || lead > LONGEST_LEAD) this.jump(s.tick + FIRST_LEAD);
    else if (late > JUMP) this.jump(Math.min(this.tick + late, s.tick + LONGEST_LEAD));
  }

  private jump(tick: number): void {
    // The server tells of a ship once and not again while it sails on, so it has to come along.
    const skipped = this.tick < 0 ? 0 : tick - this.tick;
    for (const t of this.things)
      for (let k = Math.abs(skipped); k > 0 && t.speed > 0; k--)
        moveThing(t, this.ground, Math.sign(skipped) * TICK);
    for (const b of this.bursts) b.age = Math.max(0, b.age + skipped * TICK);
    this.tick = this.since = tick;
    this.slacks = [];
    this.history.length = 0;
  }

  private frame(p: Plane): Airframe {
    let f = this.frames.get(p.type);
    if (!f) this.frames.set(p.type, (f = buildAirframe(AIRCRAFT[p.type])));
    return f;
  }

  private fly(p: Plane, command: PilotCommand): void {
    const frame = this.frame(p);
    stepControls(p.flight, frame, command, TICK);
    stepFlight(p.flight, frame, TICK, this.ground);
  }

  /** Brings another aircraft from the moment of the snapshot to the present step. */
  private follow(o: Seen, tick: number): void {
    const t = this.tracks.get(o.id);
    if (!t) return;
    const p = t.plane;
    const s = p.flight;
    const old = { position: { ...s.position }, attitude: { ...s.attitude } };
    dress(p, o);
    if (o.status === 'gone') return;
    p.rounds = p.rounds.map(() => 99);
    copy(s.position, o.position);
    copy(s.velocity, o.velocity);
    copyQuat(s.attitude, o.attitude);
    copy(s.rate, o.rate);
    if (o.status !== 'down')
      for (let left = (this.tick - tick) * TICK; left > 1e-6; left -= STRIDE)
        coast(s, Math.min(left, STRIDE));
    else carry(p, this.ground, (this.tick - tick) * TICK);
    s.touch.clearance = s.position.y - this.ground.height(s.position.x, s.position.z);
    this.smooth(t, old);
  }

  /** Repeats the commands the server has not seen yet on top of what it says. */
  private correct(o: Self, tick: number): void {
    const t = this.tracks.get(o.id);
    if (!t) return;
    const p = t.plane;
    const old = { position: { ...p.flight.position }, attitude: { ...p.flight.attitude } };
    const fired = Math.max(0, p.shots - o.shots);
    p.status = 'flying';
    p.lost = false;
    p.flight = o.flight;
    p.damage = o.damage;
    p.bombs = o.bombs;
    p.load = o.load;
    p.special = o.special;
    p.still = o.still;
    p.grounded = o.grounded;
    p.hits = o.hits;
    p.sensors = o.sensors;
    // Rounds that left the guns here have not yet left them there.
    if (fired === 0 || o.rounds.some((n, i) => n > p.rounds[i]! + 40)) {
      p.rounds = o.rounds;
      p.shots = o.shots;
    }
    while (this.history.length > 1 && this.history[1]!.tick <= tick + 1) this.history.shift();
    let i = 0;
    for (let k = tick + 1; k <= this.tick; k++) {
      while (i + 1 < this.history.length && this.history[i + 1]!.tick <= k) i++;
      // The deck below was there where it was, not where it is by now.
      this.sea?.sail((k - 1 - this.tick) * TICK);
      this.fly(p, this.history[i]?.command ?? this.command);
    }
    this.sea?.sail();
    this.correction = this.smooth(t, old);
  }

  /** Keeps an aircraft drawn where it was, and lets it slide to where it should be. */
  private smooth(t: Tracked, old: { position: Vec3; attitude: Quat }): number {
    const s = t.plane.flight;
    const moved = sub(vec(), old.position, s.position);
    const off = length(moved);
    // Where it was a step ago moves along, or it would jump between the two.
    sub(t.before.position, t.before.position, moved);
    addScaled(t.offset, t.offset, moved, 1);
    const back = quat(-s.attitude.x, -s.attitude.y, -s.attitude.z, s.attitude.w);
    const turned = multiply(quat(), old.attitude, back);
    multiply(t.twist, t.twist, turned);
    multiply(t.before.attitude, conjugate(turned), t.before.attitude);
    if (length(t.offset) > MOVED) {
      set(t.offset, 0, 0, 0);
      copyQuat(t.twist, STILL);
      copy(t.before.position, s.position);
      copyQuat(t.before.attitude, s.attitude);
    }
    return off;
  }

  private takeThings(s: Snapshot): void {
    for (const o of s.things) {
      let t = this.things.find((k) => k.id === o.id);
      if (!t) {
        t = placeThing(o.id, { ...o, track: undefined } as never, this.ground);
        this.things.push(t);
        if (hasDeck(t.kind)) {
          this.ground = this.sea ??= new Sea(this.ground);
          this.sea.launch(t);
        }
      }
      const { position, velocity, ...rest } = o;
      Object.assign(t, rest);
      copy(t.position, position);
      copy(t.velocity, velocity);
      // The way of a deck has to be exact: aircraft stand on it.
      if (hasDeck(t.kind))
        set(t.velocity, Math.sin(t.heading) * t.speed, 0, -Math.cos(t.heading) * t.speed);
      // Whatever hangs or stands has nothing to catch up with.
      for (let k = s.tick; k < this.tick && t.speed > 0; k++) moveThing(t, this.ground, TICK);
    }
    this.sea?.sail();
  }

  private takeBombs(s: Snapshot): void {
    this.bombs = s.bombs;
    for (const b of this.bombs)
      for (let left = (this.tick - s.tick) * TICK; left > 1e-6; left -= STRIDE)
        this.drop(b, Math.min(left, STRIDE));
  }

  private takeMissiles(s: Snapshot): void {
    this.missiles = s.missiles;
    for (const m of this.missiles)
      for (let left = (this.tick - s.tick) * TICK; left > 1e-6; left -= STRIDE)
        this.pursue(m, Math.min(left, STRIDE));
  }

  private takeBursts(s: Snapshot): void {
    for (const b of s.bursts) {
      for (let left = (this.tick - s.tick) * TICK; left > 1e-6; left -= STRIDE)
        runWave(b, Math.min(left, STRIDE));
      const i = this.bursts.findIndex((o) => o.id === b.id);
      if (i < 0) this.bursts.push(b);
      else this.bursts[i] = b;
    }
  }

  /** Between two snapshots a missile steers here as it does on the server, as far as one knows. */
  private pursue(m: Missile, dt: number): void {
    const q = m.fooled ? undefined : this.tracks.get(m.target)?.plane;
    stepMissile(m, q?.flight ?? null, dt);
  }

  private drop(b: Bomb, dt: number): void {
    if (b.landed) return;
    b.age += dt;
    if (b.run >= 0) {
      runOn(b, this.ground, dt);
      return;
    }
    fall(b.kind, b.at, b.velocity, dt, b.age);
    const h = this.ground.height(b.at.x, b.at.z);
    if (b.kt > 0) {
      // The server says when it goes off; until then it stays where that will be.
      b.landed = b.at.y <= h + burstHeight(b.kind);
      return;
    }
    if (b.at.y > h) return;
    b.at.y = h;
    if (torpedoOf(b.kind) && this.ground.isWater(b.at.x, b.at.z)) plunge(b);
    else b.landed = true;
  }

  private happen(e: BattleEvent): void {
    this.events.push(e);
    if (e.kind === 'shock')
      for (const b of this.bursts)
        if (b.by === e.by && !b.struck.includes(e.plane)) b.struck.push(e.plane);
    if (e.kind === 'shot' && e.velocity) this.shots.add(e.weapon, e.plane, true, e.at, e.velocity);
  }

  /** Takes bullets away that have come down or flown for too long. */
  private land(): void {
    const { shots } = this;
    for (let i = shots.count - 1; i >= 0; i--) {
      const x = shots.x[i]!;
      const y = shots.y[i]!;
      const z = shots.z[i]!;
      const old = shots.age[i]! > LONGEST_FLIGHT;
      if (!old && (y > 1200 || y >= this.ground.height(x, z))) continue;
      if (!old)
        this.events.push({
          kind: 'splash',
          at: { x, y: this.ground.height(x, z), z },
          water: this.ground.isWater(x, z),
          weapon: WEAPON_LIST[shots.weapon[i]!]!,
        });
      shots.remove(i);
    }
  }
}

/** Lets the wave of a nuclear explosion run on as the server does. */
function runWave(b: Burst, dt: number): void {
  if (faded(b)) b.age += dt;
  else spread(b, dt);
}

const STILL = quat();
const conjugate = (q: Quat): Quat => quat(-q.x, -q.y, -q.z, q.w);
