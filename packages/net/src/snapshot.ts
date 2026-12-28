import {
  AIRCRAFT,
  AIRCRAFT_IDS,
  BOMBS,
  MISSILE_IDS,
  NUCLEAR_IDS,
  TARGETS,
  type AircraftId,
  type BombId,
  type NuclearId,
  type Side,
  type TargetId,
} from '@df3d/aircraft';
import { quat, vec, type Quat, type Vec3 } from '@df3d/shared';
import {
  createFlight,
  noDamage,
  type BattleEvent,
  type Bomb,
  type Burst,
  type Damage,
  sensorsFor,
  type FlightState,
  type Missile,
  type Plane,
  type Sensors,
  type Special,
  type Thing,
  type Track,
} from '@df3d/sim';
import { Reader, Writer } from './bytes.ts';
import { SNAPSHOT } from './command.ts';
import { readEvent, writeEvent } from './events.ts';
import { readPlain, writePlain } from './plain.ts';

const SIDES: readonly Side[] = ['allies', 'axis'];
const STATUS: readonly Plane['status'][] = ['flying', 'falling', 'down', 'gone'];
const THING_STATUS: readonly Thing['status'][] = ['whole', 'falling', 'destroyed', 'away'];
const TARGET_IDS = Object.keys(TARGETS) as TargetId[];
const BOMB_IDS = Object.keys(BOMBS) as BombId[];

/** The aircraft of the receiver in full, so that he can fly it on by himself. */
export interface Self {
  id: number;
  type: AircraftId;
  flight: FlightState;
  damage: Damage;
  rounds: number[];
  bombs: number;
  load: number;
  special: Special | null;
  still: number;
  grounded: boolean;
  shots: number;
  hits: number;
  sensors: Sensors | null;
}

/** What changes rarely: sent when somebody appears, and when another pilot takes the controls. */
export interface Intro {
  id: number;
  type: AircraftId;
  side: Side;
  team: number;
  /** A player flies it. */
  player: boolean;
  /** Empty = nobody with a name. */
  name: string;
  group: string;
  /** The nuclear bomb one can see below it; nobody can see how it is set. */
  special: NuclearId | null;
}

/** Another aircraft, as much as one can see of it. */
export interface Seen {
  id: number;
  status: Plane['status'];
  lost: boolean;
  jumped: boolean;
  grounded: boolean;
  firePrimary: boolean;
  fireSecondary: boolean;
  position: Vec3;
  velocity: Vec3;
  attitude: Quat;
  rate: Vec3;
  load: number;
  stall: number;
  controls: { pitch: number; roll: number; yaw: number };
  flaps: number;
  gear: number;
  airBrakes: number;
  throttle: number;
  rpm: number;
  power: number;
  heat: number;
  engines: number[];
  /** What is still there: wings, tailplane, fin, fuselage, legs. */
  whole: boolean[];
  steam: boolean;
  petrol: boolean;
  fire: number;
  bombs: number;
  /** The afterburner is lit, and how many missiles of each kind hang there. */
  lit: boolean;
  arms: number[];
}

export interface ThingState {
  id: number;
  kind: TargetId;
  side: Side;
  group: string;
  status: Thing['status'];
  position: Vec3;
  velocity: Vec3;
  heading: number;
  speed: number;
  covered: number;
  since: number;
  /** What it has taken so far; the fires on a carrier follow it. */
  damage: number;
  track: Track | null;
}

export interface Snapshot {
  tick: number;
  /** Steps between the newest command of the receiver and this moment; null = none has come. */
  slack: number | null;
  /** The present aircraft of the receiver, or the last one; 0 = none. */
  own: number;
  self: Self | null;
  intros: Intro[];
  planes: Seen[];
  things: ThingState[];
  bombs: Bomb[];
  missiles: Missile[];
  /** Those that are new to the receiver, or whose waves are still under way. */
  bursts: Burst[];
  events: BattleEvent[];
}

const NO_SLACK = -0x8000;

/** The parts of a snapshot that are the same for everybody are written only once. */
export interface Parts {
  self: Uint8Array | null;
  intros: readonly Uint8Array[];
  planes: readonly Uint8Array[];
  things: readonly Uint8Array[];
  bombs: readonly Uint8Array[];
  missiles: readonly Uint8Array[];
  bursts: readonly Uint8Array[];
  events: readonly Uint8Array[];
}

export function writeSnapshot(
  head: Pick<Snapshot, 'tick' | 'slack' | 'own'>,
  parts: Parts,
): Uint8Array {
  const w = new Writer(2048);
  w.u8(SNAPSHOT);
  w.u32(head.tick);
  w.i16(head.slack === null ? NO_SLACK : Math.max(-3000, head.slack));
  w.u16(head.own);
  w.u8(parts.self ? 1 : 0);
  if (parts.self) w.bytes(parts.self);
  const { intros, planes, things, bombs, missiles, bursts, events } = parts;
  for (const list of [intros, planes, things, bombs, missiles, bursts, events]) {
    w.u16(list.length);
    for (const b of list) w.bytes(b);
  }
  return w.done();
}

export function readSnapshot(bytes: Uint8Array): Snapshot {
  const r = new Reader(bytes);
  if (r.u8() !== SNAPSHOT) throw new RangeError('not a snapshot');
  const list = <T>(read: (r: Reader) => T): T[] => Array.from({ length: r.u16() }, () => read(r));
  const tick = r.u32();
  const slack = r.i16();
  return {
    tick,
    slack: slack === NO_SLACK ? null : slack,
    own: r.u16(),
    self: r.u8() !== 0 ? readSelf(r) : null,
    intros: list(readIntro),
    planes: list(readSeen),
    things: list(readThing),
    bombs: list(readBomb),
    missiles: list(readMissile),
    bursts: list(readBurst),
    events: list(readEvent),
  };
}

const bytesOf = (size: number, write: (w: Writer) => void): Uint8Array => {
  const w = new Writer(size);
  write(w);
  return w.done();
};

const engines = (type: AircraftId): number => AIRCRAFT[type].engine.mounts.length;
const typeOf = (r: Reader): AircraftId => AIRCRAFT_IDS[r.u8()] ?? AIRCRAFT_IDS[0]!;

const flights = new Map<AircraftId, FlightState>();
const sampleFlight = (type: AircraftId): FlightState => {
  let s = flights.get(type);
  if (!s) flights.set(type, (s = createFlight(type, vec(), vec(), quat(), 0)));
  return s;
};

export const packSelf = (p: Plane): Uint8Array =>
  bytesOf(512, (w) => {
    w.u16(p.id);
    w.u8(AIRCRAFT_IDS.indexOf(p.type));
    writePlain(w, { ...sampleFlight(p.type) }, { ...p.flight });
    writePlain(w, { ...noDamage(engines(p.type)) }, { ...p.damage });
    w.u8(p.rounds.length);
    for (const n of p.rounds) w.u16(n);
    w.u8(p.bombs);
    w.u8(p.load);
    w.u8(p.special ? NUCLEAR_IDS.indexOf(p.special.weapon) + 1 : 0);
    w.f32(p.special?.kt ?? 0);
    w.f32(p.still);
    w.flags(p.grounded);
    w.u16(p.shots);
    w.u16(p.hits);
    if (p.sensors) writePlain(w, { ...sensorsFor(AIRCRAFT[p.type]) }, { ...p.sensors });
  });

function readSelf(r: Reader): Self {
  const id = r.u16();
  const type = typeOf(r);
  const flight = createFlight(type, vec(), vec(), quat(), 0);
  const damage = noDamage(engines(type));
  readPlain(r, flight as unknown as Record<string, unknown>);
  readPlain(r, damage as unknown as Record<string, unknown>);
  const self = {
    id,
    type,
    flight,
    damage,
    rounds: Array.from({ length: r.u8() }, () => r.u16()),
    bombs: r.u8(),
    load: r.u8(),
    special: specialOf(NUCLEAR_IDS[r.u8() - 1], r.f32()),
    still: r.f32(),
    grounded: r.flags()(0),
    shots: r.u16(),
    hits: r.u16(),
  };
  const sensors = sensorsFor(AIRCRAFT[type]);
  if (sensors) readPlain(r, sensors as unknown as Record<string, unknown>);
  return { ...self, sensors };
}

export const packIntro = (p: Plane): Uint8Array =>
  bytesOf(48, (w) => {
    w.u16(p.id);
    w.u8(AIRCRAFT_IDS.indexOf(p.type));
    w.u8(SIDES.indexOf(p.side));
    w.u8(p.team);
    w.flags(p.pilot === 'player');
    w.text(p.name === AIRCRAFT[p.type].shortName ? '' : p.name);
    w.text(p.group);
    w.u8(p.special ? NUCLEAR_IDS.indexOf(p.special.weapon) + 1 : 0);
  });

const specialOf = (weapon: NuclearId | undefined, kt: number): Special | null =>
  weapon ? { weapon, kt } : null;

const readIntro = (r: Reader): Intro => ({
  id: r.u16(),
  type: typeOf(r),
  side: SIDES[r.u8()] ?? 'allies',
  team: r.u8(),
  player: r.flags()(0),
  name: r.text(),
  group: r.text(),
  special: NUCLEAR_IDS[r.u8() - 1] ?? null,
});

/** Finest steps of speed (m/s), turning (rad/s) and load. */
const V = 0.04;
const W = 0.0005;
const G = 0.002;
const MISSILE_V = 0.06;
const RPM = 20;
const KILOWATT = 1000;

export const packSeen = (p: Plane): Uint8Array =>
  bytesOf(64, (w) => {
    w.u16(p.id);
    w.u8(STATUS.indexOf(p.status));
    if (p.status === 'gone') return w.flags(p.lost, p.jumped);
    const s = p.flight;
    const h = s.health;
    const d = p.damage;
    const { guns } = AIRCRAFT[p.type];
    const loaded = (group: string): boolean =>
      guns.some((g, i) => g.group === group && p.rounds[i]! > 0);
    const c = p.command;
    w.flags(
      p.lost,
      p.jumped,
      p.grounded,
      p.status === 'flying' && c.firePrimary && loaded('primary'),
      p.status === 'flying' && c.fireSecondary && loaded('secondary'),
      d.coolantLeak > 0 && s.coolant > 0.01,
      d.fuelLeak > 0.04 && s.fuel > 0,
      AIRCRAFT[p.type].engine.kind === 'jet' && s.inflow > 0.5,
    );
    w.place(s.position);
    w.small(s.velocity, V);
    w.turn(s.attitude);
    w.small(s.rate, W);
    w.i16(s.load / G);
    w.share(s.stall);
    for (const v of [s.controls.pitch, s.controls.roll, s.controls.yaw]) w.share(v / 2 + 0.5);
    w.share(s.flaps);
    w.share(s.gear);
    w.share(s.airBrakes);
    w.share(s.throttle);
    w.u8(s.rpm / RPM);
    w.u16(s.power / KILOWATT);
    w.share(s.heat / 2);
    w.flags(...PARTS.map((k) => h[k] > 0), h.legs[0] > 0, h.legs[1] > 0);
    w.share(d.fire);
    w.u8(p.bombs);
    w.u8(h.engines.length);
    for (const e of h.engines) w.share(e);
    const arms = p.sensors?.left ?? [];
    w.u8(arms.length);
    for (const a of arms) w.u8(a);
  });

const PARTS = ['leftWing', 'rightWing', 'tailplane', 'fin', 'fuselage'] as const;

function readSeen(r: Reader): Seen {
  const id = r.u16();
  const status = STATUS[r.u8()] ?? 'gone';
  const on = r.flags();
  const bare = status === 'gone';
  const seen: Seen = {
    id,
    status,
    lost: on(0),
    jumped: on(1),
    grounded: !bare && on(2),
    firePrimary: !bare && on(3),
    fireSecondary: !bare && on(4),
    steam: !bare && on(5),
    petrol: !bare && on(6),
    position: bare ? vec() : r.place(),
    velocity: bare ? vec() : r.small(V),
    attitude: bare ? quat() : r.turn(),
    rate: bare ? vec() : r.small(W),
    load: bare ? 0 : r.i16() * G,
    stall: bare ? 0 : r.share(),
    controls: { pitch: 0, roll: 0, yaw: 0 },
    flaps: 0,
    gear: 0,
    airBrakes: 0,
    throttle: 0,
    rpm: 0,
    power: 0,
    heat: 0,
    engines: [],
    whole: [],
    fire: 0,
    bombs: 0,
    lit: !bare && on(7),
    arms: [],
  };
  if (bare) return seen;
  const side = (): number => r.share() * 2 - 1;
  seen.controls = { pitch: side(), roll: side(), yaw: side() };
  seen.flaps = r.share();
  seen.gear = r.share();
  seen.airBrakes = r.share();
  seen.throttle = r.share();
  seen.rpm = r.u8() * RPM;
  seen.power = r.u16() * KILOWATT;
  seen.heat = r.share() * 2;
  const whole = r.flags();
  seen.whole = Array.from({ length: PARTS.length + 2 }, (_, i) => whole(i));
  seen.fire = r.share();
  seen.bombs = r.u8();
  seen.engines = Array.from({ length: r.u8() }, () => r.share());
  seen.arms = Array.from({ length: r.u8() }, () => r.u8());
  return seen;
}

/** Takes over what is seen into an aircraft of the receiver; its motion apart. */
export function dress(p: Plane, o: Seen): void {
  p.status = o.status;
  p.lost = o.lost;
  p.jumped = o.jumped;
  if (o.status === 'gone') return;
  const s = p.flight;
  p.grounded = o.grounded;
  p.command.firePrimary = o.firePrimary;
  p.command.fireSecondary = o.fireSecondary;
  p.bombs = o.bombs;
  p.damage.coolantLeak = o.steam ? 0.01 : 0;
  p.damage.fuelLeak = o.petrol ? 0.1 : 0;
  p.damage.fire = o.fire;
  Object.assign(s.controls, o.controls);
  s.load = o.load;
  s.stall = o.stall;
  s.flaps = o.flaps;
  s.gear = o.gear;
  s.airBrakes = o.airBrakes;
  s.throttle = o.throttle;
  s.rpm = o.rpm;
  s.power = o.power;
  s.heat = o.heat;
  s.health.engines = o.engines;
  PARTS.forEach((k, i) => (s.health[k] = o.whole[i] ? 1 : 0));
  s.health.legs = [o.whole[5] ? 1 : 0, o.whole[6] ? 1 : 0];
  const { engine, gear } = AIRCRAFT[p.type];
  if (engine.kind === 'jet') s.inflow = o.lit ? 1 : 0;
  // What the pilot's instruments say is known only as long as the server sends it.
  if (p.sensors)
    Object.assign(p.sensors, { left: o.arms, target: 0, lock: 0, painted: false, chased: false });
  const down = o.gear > 0.5 || gear.fixed === true;
  const wheel = o.grounded && down ? 0.1 : 0;
  s.touch.wheels = [wheel, wheel, wheel];
  s.touch.belly = o.grounded && !down;
}

export const packThing = (t: Thing): Uint8Array =>
  bytesOf(64, (w) => {
    w.u16(t.id);
    w.u8(TARGET_IDS.indexOf(t.kind));
    w.u8(SIDES.indexOf(t.side));
    w.u8(THING_STATUS.indexOf(t.status));
    w.text(t.group);
    w.place(t.position);
    w.small(t.velocity, V);
    w.f32(t.heading);
    w.f32(t.speed);
    w.f32(t.covered);
    w.f32(t.since);
    w.f32(t.damage);
    w.u8(t.track?.length ?? 0);
    for (const at of t.track ?? []) w.place(at);
  });

function readThing(r: Reader): ThingState {
  const t = {
    id: r.u16(),
    kind: TARGET_IDS[r.u8()] ?? TARGET_IDS[0]!,
    side: SIDES[r.u8()] ?? 'allies',
    status: THING_STATUS[r.u8()] ?? 'away',
    group: r.text(),
    position: r.place(),
    velocity: r.small(V),
    heading: r.f32(),
    speed: r.f32(),
    covered: r.f32(),
    since: r.f32(),
    damage: r.f32(),
  };
  const track = Array.from({ length: r.u8() }, () => r.place());
  return { ...t, track: track.length > 0 ? track : null };
}

export const packBomb = (b: Bomb): Uint8Array =>
  bytesOf(40, (w) => {
    w.u16(b.id);
    w.u8(BOMB_IDS.indexOf(b.kind));
    w.u16(b.by);
    w.u8(SIDES.indexOf(b.side));
    w.flags(b.landed);
    w.place(b.at);
    w.small(b.velocity, V);
    w.f32(b.age);
    w.f32(b.delay);
    w.f32(b.run);
    w.f32(b.kt);
  });

const readBomb = (r: Reader): Bomb => ({
  id: r.u16(),
  kind: BOMB_IDS[r.u8()] ?? BOMB_IDS[0]!,
  by: r.u16(),
  side: SIDES[r.u8()] ?? 'allies',
  landed: r.flags()(0),
  at: r.place(),
  velocity: r.small(V),
  age: r.f32(),
  delay: r.f32(),
  run: r.f32(),
  kt: r.f32(),
});

export const packBurst = (b: Burst): Uint8Array =>
  bytesOf(48, (w) => {
    w.u16(b.id);
    w.u8(BOMB_IDS.indexOf(b.kind));
    w.u16(b.by);
    w.place(b.at);
    w.f32(b.kt);
    w.f32(b.age);
    w.f32(b.radius);
    w.u8(b.struck.length);
    for (const id of b.struck) w.u16(id);
  });

const readBurst = (r: Reader): Burst => ({
  id: r.u16(),
  kind: BOMB_IDS[r.u8()] ?? BOMB_IDS[0]!,
  by: r.u16(),
  at: r.place(),
  kt: r.f32(),
  age: r.f32(),
  radius: r.f32(),
  struck: Array.from({ length: r.u8() }, () => r.u16()),
  heat: {},
});

export const packMissile = (m: Missile): Uint8Array =>
  bytesOf(40, (w) => {
    w.u16(m.id);
    w.u8(MISSILE_IDS.indexOf(m.kind));
    w.u16(m.by);
    w.u8(m.team);
    w.u16(m.target);
    w.place(m.at);
    w.small(m.velocity, MISSILE_V);
    w.f32(m.age);
    w.flags(m.fooled > 0);
  });

const readMissile = (r: Reader): Missile => ({
  id: r.u16(),
  kind: MISSILE_IDS[r.u8()] ?? MISSILE_IDS[0]!,
  by: r.u16(),
  team: r.u8(),
  target: r.u16(),
  at: r.place(),
  velocity: r.small(MISSILE_V),
  age: r.f32(),
  fooled: r.flags()(0) ? 1 : 0,
  memory: null,
});

export const packEvent = (e: BattleEvent): Uint8Array => bytesOf(48, (w) => writeEvent(w, e));
