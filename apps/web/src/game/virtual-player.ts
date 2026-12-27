import { AIRCRAFT, type AircraftId } from '@df3d/aircraft';
import {
  addScaled,
  clamp,
  createRng,
  distance,
  dot,
  length,
  normalize,
  rotate,
  sub,
  unrotate,
  vec,
  type Rng,
  type Vec3,
} from '@df3d/shared';
import { leadPoint, SKILLS, World, type Entry, type Plane } from '@df3d/sim';
import { LEVEL_GROUND } from '@df3d/world';
import type { Keys } from '../input/keys.ts';
import type { Mouse } from '../input/mouse.ts';
import type { Pad } from '../input/pad.ts';
import { MOUSE_RATE, PilotInput, TOUCH_RATE } from '../input/pilot.ts';
import { gain, Touch } from '../input/touch.ts';
import { AimFrame } from './aim-frame.ts';
import { AimHelp, type HelpLevel } from './aim-help.ts';
import { DEFAULT_SETTINGS } from './settings.ts';

/**
 * A simple pilot with the hand of a person: what he sees reaches his hand late, his strokes are short
 * and never quite right, and a thumb has to be lifted before it can go on. He tells how hard it is to
 * hit something with a mouse or with fingers. The numbers are usual for people and not measured on
 * anybody, so only the comparison between two hands says something.
 */
interface Hand {
  /** Seconds between two strokes, and from the eye to the hand. */
  beat: number;
  late: number;
  /** Error of a stroke as a share of its way, and the smallest one (points). */
  error: number;
  trembles: number;
  /** Farthest way (points) before the hand has to go back, and the seconds that takes. */
  reach: number;
  back: number;
  /** Points per second. */
  fastest: number;
  /** How much of the motion of a target the hand follows by itself. */
  leads: number;
}

export const HANDS = {
  mouse: {
    ...{ beat: 0.15, late: 0.2, error: 0.08, trembles: 1.5, reach: 700, back: 0.2 },
    ...{ fastest: 2500, leads: 0.75 },
  },
  thumb: {
    ...{ beat: 0.2, late: 0.22, error: 0.18, trembles: 2.5, reach: 120, back: 0.18 },
    ...{ fastest: 900, leads: 0.4 },
  },
} as const satisfies Record<string, Hand>;

export interface Trial {
  hand: keyof typeof HANDS;
  help: HelpLevel;
  own: AircraftId;
  enemy: AircraftId;
  /** How well the enemy flies; the lowest one of `SKILLS` when left out. */
  skill?: number;
  seed: number;
  /** Seconds. */
  limit: number;
}

export interface TrialResult {
  /** Seconds until the enemy was lost; null = he got away. */
  won: number | null;
  lost: boolean;
  shots: number;
  hits: number;
}

const FRAME = 1 / 60;
const GROUND = { ...LEVEL_GROUND, halfWidth: 60_000, halfDepth: 60_000 };
/** The sight is shown up to this distance (m); he shoots from closer than the second one. */
const SHOWN = 750;
const SHOOTS = 420;

interface Look {
  at: number;
  right: number;
  up: number;
}

/** One against one, from a good position behind the enemy. */
export function trial(o: Trial): TrialResult {
  const { hand, help, own, enemy, seed, limit, skill = SKILLS[0] } = o;
  const rng = createRng(seed * 7 + 3);
  const { side } = AIRCRAFT[own];
  const bomber = AIRCRAFT[enemy].role === 'bomber';
  const height = rng.range(1800, 3500);
  const entry = (
    e: Partial<Entry> & Pick<Entry, 'side' | 'type' | 'pilot' | 'position'>,
  ): Entry => ({
    ...{ heading: 0, speed: bomber ? 85 : 110 },
    ...e,
  });
  const world = new World({
    seed: seed * 31 + 7,
    ground: GROUND,
    entries: [
      entry({
        ...{ side, type: own, pilot: 'player', speed: 115 },
        position: vec(rng.range(-300, 300), height + rng.range(100, 300), 1100),
      }),
      entry({
        ...{ side: side === 'allies' ? 'axis' : 'allies', type: enemy, pilot: 'bot' },
        ...{ position: vec(0, height, 0), skill },
        route: [vec(0, height, -9000), vec(4000, height, -30_000)],
      }),
    ],
  });
  const [me, foe] = world.planes as [Plane, Plane];
  const player = new VirtualPlayer(hand, help, rng);
  player.aim.reset(me.flight.attitude);
  let won: number | null = null;
  while (world.time < limit && me.status === 'flying') {
    world.command(me.id, player.step(me, foe));
    world.step();
    world.step();
    if (foe.status === 'flying') continue;
    won = world.time;
    break;
  }
  return { won, lost: me.status !== 'flying', shots: me.shots, hits: me.hits };
}

class VirtualPlayer {
  readonly aim = new AimFrame();
  private readonly touch = new Touch();
  private readonly moved = { dx: 0, dy: 0 };
  private readonly mouse: Pick<Mouse, 'take' | 'locked' | 'zoom' | 'release' | 'fire'>;
  private readonly input: PilotInput;
  private readonly help = new AimHelp();
  private readonly level: HelpLevel;
  private readonly hand: Hand;
  private readonly fingers: boolean;
  private readonly rng: Rng;
  private now = 0;
  private fires = false;
  /** What he has seen lately, and the strokes that he has not seen the effect of yet. */
  private readonly looks: Look[] = [];
  private readonly strokes: { at: number; right: number; up: number }[] = [];
  private stroke = { left: 0, vx: 0, vy: 0 };
  private free = 0;
  private way = { x: 0, y: 0 };
  private start = { x: 0, y: 0 };
  private down = false;
  /** Passing the enemy until this time. */
  private passes = 0;
  private side = 1;

  constructor(hand: keyof typeof HANDS, help: HelpLevel, rng: Rng) {
    this.hand = HANDS[hand];
    this.fingers = hand === 'thumb';
    this.level = this.fingers ? help : 'off';
    this.rng = rng;
    const { moved } = this;
    const keys = {
      ...{ takePressed: () => [], isHeld: () => false, axis: () => 0, clear: () => undefined },
    };
    const take = () => {
      const m = { ...moved, wheel: 0 };
      moved.dx = moved.dy = 0;
      return m;
    };
    this.mouse = { take, locked: true, zoom: false, release: false, fire: false };
    this.input = new PilotInput(
      keys as unknown as Keys,
      this.mouse as unknown as Mouse,
      { read: () => null } as unknown as Pad,
      this.touch,
    );
    this.input.reset(false);
  }

  step(me: Plane, foe: Plane) {
    this.now += FRAME;
    const { aim, input } = this;
    const s = me.flight;
    const away = distance(s.position, foe.flight.position);
    const sight = away < SHOWN ? leadPoint(me, foe.flight) : null;
    const wanted = this.wish(me, foe, away, sight);
    const v = unrotate(vec(), aim.attitude, wanted);
    this.looks.push({
      at: this.now,
      right: Math.atan2(v.x, -v.z),
      up: Math.atan2(v.y, Math.hypot(v.x, v.z)),
    });
    if (this.looks.length > 60) this.looks.shift();
    this.move();
    input.aboard(me);
    const before = { ...aim.direction() };
    input.update(FRAME, aim, { ...DEFAULT_SETTINGS, touchSteering: 'drag' });
    const after = unrotate(vec(), aim.attitude, before);
    this.strokes.push({
      at: this.now,
      right: -Math.atan2(after.x, -after.z),
      up: -Math.atan2(after.y, Math.hypot(after.x, after.z)),
    });
    if (this.strokes.length > 60) this.strokes.shift();
    const to = sight && normalize(vec(), sub(vec(), sight, s.position));
    const { held, drag } = input;
    input.slow = this.help.update(aim, this.level, foe.id, to, held, drag, FRAME);
    aim.level(FRAME);
    // He shoots when it looks right, as it did a moment ago.
    const nose = rotate(vec(), s.attitude, vec(0, 0, -1));
    const good = to !== null && away < SHOOTS && dot(nose, to) > Math.cos(0.012 + 5 / away);
    if (good !== this.fires && this.rng.next() < 0.12) {
      this.fires = good;
      this.mouse.fire = good && !this.fingers;
      if (this.fingers && good) this.touch.down(2, 'fire', 700, 300, this.now * 1000);
      if (this.fingers && !good) this.touch.up(2);
    }
    input.command.throttle = this.throttle(me, foe, away);
    input.command.boost = away > 500;
    return input.command;
  }

  /** Where he wants to point. */
  private wish(me: Plane, foe: Plane, away: number, sight: Vec3 | null): Vec3 {
    const s = me.flight;
    if (away < 110 && this.now > this.passes) {
      this.passes = this.now + 2.2;
      this.side = this.rng.next() < 0.5 ? 1 : -1;
    }
    if (this.now < this.passes) {
      // Over him and away, and then around again.
      const f = normalize(vec(), foe.flight.velocity);
      return normalize(vec(), vec(f.x - f.z * this.side * 0.6, 0.45, f.z + f.x * this.side * 0.6));
    }
    const time = clamp(away / 400, 0, 3);
    const at = sight ?? addScaled(vec(), foe.flight.position, foe.flight.velocity, time);
    return normalize(vec(), sub(vec(), at, s.position));
  }

  private throttle(me: Plane, foe: Plane, away: number): number {
    const closing = length(me.flight.velocity) - length(foe.flight.velocity);
    return clamp(0.75 + (away - 220) * 0.004 - closing * 0.03, 0.15, 1);
  }

  /** One stroke after the other, each from what he saw a moment ago. */
  private move(): void {
    const { hand, rng, input } = this;
    if (this.stroke.left > 0) {
      this.stroke.left -= FRAME;
      this.shift(this.stroke.vx * FRAME, this.stroke.vy * FRAME);
      return;
    }
    if (this.now < this.free) return;
    if (!this.down) {
      this.down = true;
      this.way = { ...this.start };
      if (this.fingers)
        this.touch.down(1, 'steer', 150 + this.way.x, 200 + this.way.y, this.now * 1000);
    }
    const seen = this.looks.findLast((l) => l.at <= this.now - hand.late);
    const older = this.looks.findLast((l) => l.at <= this.now - hand.late - 0.15);
    if (!seen) return;
    // What the hand has done since then he knows without looking.
    const done = this.strokes.filter((k) => k.at > seen.at);
    const own = done.reduce((a, k) => ({ right: a.right + k.right, up: a.up + k.up }), {
      right: 0,
      up: 0,
    });
    const gap = older ? seen.at - older.at : 1;
    const inside = this.strokes.filter((k) => older && k.at > older.at && k.at <= seen.at);
    const drift = (key: 'right' | 'up'): number =>
      older ? (seen[key] - older[key] + inside.reduce((a, k) => a + k[key], 0)) / gap : 0;
    const ahead = (hand.late + hand.beat) * hand.leads;
    const right = seen.right - own.right + drift('right') * ahead;
    const up = seen.up - own.up + drift('up') * ahead;
    const rate = this.fingers ? TOUCH_RATE * input.slow : MOUSE_RATE;
    const blur = (): number => 1 + (rng.next() + rng.next() - 1) * 2 * hand.error;
    const shake = (): number => (rng.next() + rng.next() - 1) * 2 * hand.trembles;
    // A quick thumb moves the aim farther; people learn to expect that.
    const points = Math.hypot(right, up) / rate;
    let far = points;
    if (this.fingers) for (let i = 0; i < 6; i++) far = points / gain(far / hand.beat / 1000);
    const k = Math.min(far, hand.fastest * hand.beat, hand.reach * 1.6) / Math.max(points, 1e-6);
    const x = (right / rate) * k * blur() + shake();
    const y = (-up / rate) * k * blur() + shake();
    // From the middle to the edge there is less room than from one edge to the other.
    if (Math.hypot(this.way.x + x, this.way.y + y) > hand.reach) {
      this.free = this.now + hand.back;
      this.down = false;
      this.stroke = { left: 0, vx: 0, vy: 0 };
      if (this.fingers) this.touch.up(1);
      // The next stroke begins where it has the most room.
      this.start = {
        x: clamp(-x * 0.8, -hand.reach, hand.reach),
        y: clamp(-y * 0.8, -hand.reach, hand.reach),
      };
      return;
    }
    this.stroke = { left: hand.beat, vx: x / hand.beat, vy: y / hand.beat };
  }

  private shift(dx: number, dy: number): void {
    this.way.x += dx;
    this.way.y += dy;
    if (this.fingers) this.touch.move(1, 150 + this.way.x, 200 + this.way.y, this.now * 1000);
    else {
      this.moved.dx += dx;
      this.moved.dy += dy;
    }
  }
}
