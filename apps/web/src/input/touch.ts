import { clamp, smoothstep } from '@df3d/shared';

/**
 * What a finger can rest on. Whatever is not a button belongs to `steer` on the left half of the
 * display and to `look` on the right one.
 */
export type Part =
  | 'steer'
  | 'look'
  | 'throttle'
  | 'fire'
  | 'drop'
  | 'zoom'
  | 'track'
  | 'decoy'
  | 'cycle'
  | 'pause'
  | 'view'
  | 'gear'
  | 'flaps'
  | 'brakes'
  | 'jump'
  | 'fast'
  | 'finish'
  | 'scores';

/** Buttons that do something once, like the keys of the same name. */
const TAPS = ['pause', 'view', 'gear', 'flaps', 'brakes', 'finish'] as const;
/** Buttons that stay down until the next tap: the thumb is needed for the trigger. */
const LATCHES = ['zoom', 'fast', 'scores'] as const;
export type Tap = (typeof TAPS)[number];
export type Latch = (typeof LATCHES)[number];

const isOne = <T extends Part>(list: readonly T[], p: Part): p is T =>
  (list as readonly Part[]).includes(p);

/** Way (points of the page) from the middle of the stick to its end, and what still counts as rest. */
export const REACH = 52;
const REST = 0.1;
/** A thumb that only pulls the trigger rolls a little; so far (points) it does not aim. */
const TREMBLE = 6;
/** A quick finger moves the aim this much farther than a slow one. */
const QUICK = 2.2;
/** Seconds the button of the parachute has to be held: nobody shall jump by mistake. */
export const JUMP_HOLD = 0.6;
/** The lever goes on beyond full throttle. Past the stop it gives emergency power, before it, it slips back. */
export const STOP = 1.1;
export const LEVER_END = 1.2;

/** Shortest way (points) from anywhere to an end of the lever. */
const SHORTEST = 45;

interface Finger {
  part: Part;
  x: number;
  y: number;
  /** Where it came down; the middle of the stick, which follows a thumb that goes too far. */
  from: { x: number; y: number };
  /** Time of the last move (ms) and the speed since then (points per ms). */
  at: number;
  pace: number;
  /** It has gone far enough to mean it. */
  moving: boolean;
  /** Where the throttle lever stood when it came down. */
  level: number;
}

export interface TouchState {
  /** Way of the aim since the last reading, in points of a slow finger. */
  dx: number;
  dy: number;
  /** −1…1, pulled back = nose up; null = nobody holds the stick. */
  stick: { pitch: number; roll: number } | null;
  /** Way of the finger that looks around; null = none does. */
  look: { dx: number; dy: number } | null;
  /** Where a finger has moved the throttle lever, 0…1; null = it stays. */
  throttle: number | null;
  fire: boolean;
  drop: boolean;
  track: boolean;
  decoy: boolean;
  cycle: boolean;
  jump: boolean;
  taps: Tap[];
}

/** Soft in the middle for fine corrections. */
const curve = (v: number): number =>
  Math.sign(v) * (Math.max(0, Math.abs(v) - REST) / (1 - REST)) ** 1.5;

/** Fingers on the display, whatever draws the buttons under them. */
export class Touch {
  /** `drag`: a finger moves the aim; `stick`: the thumb holds a stick where it came down. */
  steering: 'drag' | 'stick' = 'drag';
  /** Both ends of the throttle lever on the page, and how far up it stands, 0…1. */
  span = { top: 0, bottom: 200 };
  level = 1;
  readonly latched = new Set<Latch>();
  private readonly fingers = new Map<number, Finger>();
  /** Buttons pressed since the last reading: a short tap may fall between two pictures. */
  private readonly tapped = new Set<Part>();
  private aimed = { x: 0, y: 0 };
  private looked = { x: 0, y: 0 };
  private slid: number | null = null;
  private jumping = 0;

  down(id: number, part: Part, x: number, y: number, at: number): void {
    const moving = part !== 'fire';
    this.fingers.set(id, {
      ...{ part, x, y, from: { x, y }, at, pace: 0, moving },
      level: this.level,
    });
    this.tapped.add(part);
    if (isOne(LATCHES, part) && !this.latched.delete(part)) this.latched.add(part);
  }

  move(id: number, x: number, y: number, at: number): void {
    const f = this.fingers.get(id);
    if (!f) return;
    if (!f.moving) {
      if (Math.hypot(x - f.x, y - f.y) < TREMBLE) return;
      f.moving = true;
      Object.assign(f, { x, y, at });
      return;
    }
    const dx = x - f.x;
    const dy = y - f.y;
    const pace = Math.hypot(dx, dy) / Math.max(1, at - f.at);
    f.pace += (pace - f.pace) * 0.4;
    Object.assign(f, { x, y, at });
    if (f.part === 'throttle') this.slid = this.slide(f);
    else if (f.part === 'look') {
      this.looked.x += dx;
      this.looked.y += dy;
    } else if (f.part === 'steer' && this.steering === 'stick') {
      const far = Math.hypot(x - f.from.x, y - f.from.y);
      if (far > REACH) {
        f.from.x = x + ((f.from.x - x) * REACH) / far;
        f.from.y = y + ((f.from.y - y) * REACH) / far;
      }
    } else if (this.steering === 'drag' && (f.part === 'steer' || f.part === 'fire')) {
      const gain = 1 + QUICK * smoothstep(0.15, 1.3, f.pace);
      this.aimed.x += dx * gain;
      this.aimed.y += dy * gain;
    }
  }

  up(id: number): void {
    this.fingers.delete(id);
  }

  /** The player has let go of everything, or can no longer see what is under the fingers. */
  clear(): void {
    this.fingers.clear();
    this.tapped.clear();
    this.aimed = { x: 0, y: 0 };
    this.looked = { x: 0, y: 0 };
    this.slid = null;
    this.jumping = 0;
  }

  /** A finger rests on it, or did a moment ago. */
  holds(part: Part): boolean {
    return this.tapped.has(part) || this.finger(part) !== undefined;
  }

  /** Middle of the stick and the way of the thumb from there, to draw it. */
  stick(): { x: number; y: number; dx: number; dy: number } | null {
    const f = this.steering === 'stick' ? this.finger('steer') : undefined;
    return f ? { ...f.from, dx: f.x - f.from.x, dy: f.y - f.from.y } : null;
  }

  /** What the fingers have done since the last reading. */
  read(dt: number): TouchState {
    const s = this.stick();
    this.jumping = this.finger('jump') ? this.jumping + dt : 0;
    const state: TouchState = {
      dx: this.aimed.x,
      dy: this.aimed.y,
      stick: s && {
        pitch: curve(clamp(s.dy / REACH, -1, 1)),
        roll: curve(clamp(s.dx / REACH, -1, 1)),
      },
      look: this.finger('look') ? { dx: this.looked.x, dy: this.looked.y } : null,
      throttle: this.slid,
      fire: this.holds('fire'),
      drop: this.holds('drop'),
      track: this.holds('track'),
      decoy: this.holds('decoy'),
      cycle: this.holds('cycle'),
      jump: this.jumping >= JUMP_HOLD,
      taps: TAPS.filter((p) => this.tapped.has(p)),
    };
    this.tapped.clear();
    this.aimed = { x: 0, y: 0 };
    this.looked = { x: 0, y: 0 };
    this.slid = null;
    return state;
  }

  /**
   * The lever does not jump to a finger that comes down beside its grip, and yet both of its ends are
   * within reach from there: the way that is left becomes shorter instead.
   */
  private slide({ y, from, level }: Finger): number {
    const up = from.y - y;
    const way = up > 0 ? from.y - this.span.top : this.span.bottom - from.y;
    const share = clamp(Math.abs(up) / Math.max(way, SHORTEST), 0, 1);
    return level + ((up > 0 ? 1 : 0) - level) * share;
  }

  private finger(part: Part): Finger | undefined {
    for (const f of this.fingers.values()) if (f.part === part) return f;
    return undefined;
  }
}

/** Share of the way that is left right at the point to shoot at. */
const SLOWEST = 0.4;

/**
 * How much of the way of a finger the aim follows when the point to shoot at is `away` (rad) from it.
 * It never moves by itself, and the bullets fly where the nose points.
 */
export const slowdown = (away: number): number =>
  SLOWEST + (1 - SLOWEST) * smoothstep(0.02, 0.1, away);
