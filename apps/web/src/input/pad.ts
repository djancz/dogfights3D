import { clamp } from '@df3d/shared';

/** The standard layout of game controllers. */
const BUTTON = { a: 0, b: 1, x: 2, y: 3, lb: 4, rb: 5, lt: 6, rt: 7, back: 8, start: 9 } as const;

export interface PadLike {
  connected: boolean;
  axes: readonly number[];
  buttons: readonly { pressed: boolean; value: number }[];
}

export interface PadState {
  pitch: number;
  roll: number;
  yaw: number;
  lookX: number;
  lookY: number;
  /** −1…1: change of the throttle. */
  throttle: number;
  fire: boolean;
  bomb: boolean;
  decoy: boolean;
  boost: boolean;
  zoom: boolean;
  track: boolean;
  brakes: boolean;
  /** Buttons that went down since the last reading. */
  pressed: ('view' | 'flaps' | 'gear' | 'brakes' | 'pause' | 'restart')[];
  touched: boolean;
}

const DEAD = 0.12;

/** Dead zone in the middle and a soft start for fine corrections. */
export function curve(v: number, power = 1.5): number {
  if (!Number.isFinite(v)) return 0;
  const a = Math.min(1, Math.abs(v));
  return a <= DEAD ? 0 : Math.sign(v) * ((a - DEAD) / (1 - DEAD)) ** power;
}

export class Pad {
  private down = new Set<number>();

  read(pads: readonly (PadLike | null)[]): PadState | null {
    const pad = pads.find((p): p is PadLike => p !== null && p.connected);
    if (!pad) {
      this.down.clear();
      return null;
    }
    const value = (i: number): number => pad.buttons[i]?.value ?? 0;
    const held = (i: number): boolean => pad.buttons[i]?.pressed ?? false;
    const now = new Set(pad.buttons.flatMap((b, i) => (b.pressed ? [i] : [])));
    const fresh = (i: number): boolean => now.has(i) && !this.down.has(i);
    const pressed: PadState['pressed'] = [];
    if (fresh(BUTTON.y)) pressed.push('view');
    if (fresh(BUTTON.b)) pressed.push('flaps');
    if (fresh(14)) pressed.push('gear');
    if (fresh(15)) pressed.push('brakes');
    if (fresh(BUTTON.start)) pressed.push('pause');
    if (fresh(BUTTON.back)) pressed.push('restart');
    this.down = now;
    const state: PadState = {
      // The browser reports a stick pulled back as +1: pull = nose up.
      pitch: curve(pad.axes[1] ?? 0),
      roll: curve(pad.axes[0] ?? 0),
      yaw: clamp((held(BUTTON.rb) ? 1 : 0) - (held(BUTTON.lb) ? 1 : 0), -1, 1),
      lookX: curve(pad.axes[2] ?? 0),
      lookY: curve(pad.axes[3] ?? 0),
      throttle: (held(12) ? 1 : 0) - (held(13) ? 1 : 0),
      fire: value(BUTTON.rt) > 0.35,
      bomb: held(BUTTON.a),
      decoy: held(10),
      boost: held(BUTTON.x),
      zoom: value(BUTTON.lt) > 0.35,
      track: held(11),
      brakes: held(15),
      pressed,
      touched: false,
    };
    state.touched =
      now.size > 0 || Math.abs(state.pitch) + Math.abs(state.roll) + Math.abs(state.lookX) > 0.15;
    return state;
  }
}
