import { msg, t } from '../i18n.ts';

/** Actions of the keyboard and where they sit; physical keys, so layouts do not matter. */
export const BINDINGS = {
  noseUp: ['ArrowUp'],
  noseDown: ['ArrowDown'],
  rollLeft: ['ArrowLeft', 'KeyA'],
  rollRight: ['ArrowRight', 'KeyD'],
  rudderLeft: ['KeyQ'],
  rudderRight: ['KeyE'],
  throttleUp: ['KeyW'],
  throttleDown: ['KeyS'],
  boost: ['ShiftLeft', 'ShiftRight'],
  fire: ['Space'],
  bomb: ['KeyT'],
  cycle: ['KeyU'],
  // Y and Z change places between layouts, and in this hurry nobody looks for the right one.
  decoy: ['KeyZ', 'KeyY'],
  flaps: ['KeyF'],
  gear: ['KeyG'],
  brakes: ['KeyB'],
  view: ['KeyV'],
  look: ['KeyC'],
  track: ['KeyX'],
  hud: ['KeyH'],
  mute: ['KeyM'],
  bailOut: ['KeyJ'],
  fast: ['KeyN'],
  finish: ['Enter', 'NumpadEnter'],
  copilot: ['KeyL'],
  scores: ['Tab'],
  restart: ['KeyR'],
  pause: ['Escape', 'KeyP'],
} as const satisfies Record<string, readonly string[]>;

export type Action = keyof typeof BINDINGS;

export const ACTION_NAMES: Record<Action, string> = {
  noseUp: msg('Nose up'),
  noseDown: msg('Nose down'),
  rollLeft: msg('Roll left'),
  rollRight: msg('Roll right'),
  rudderLeft: msg('Rudder left'),
  rudderRight: msg('Rudder right'),
  throttleUp: msg('More throttle'),
  throttleDown: msg('Less throttle'),
  boost: msg('Emergency power or afterburner (hold)'),
  fire: msg('Fire'),
  bomb: msg('Drop a bomb, or launch a missile'),
  cycle: msg('Next kind of missile'),
  decoy: msg('Flares and chaff (hold)'),
  flaps: msg('Flaps'),
  gear: msg('Undercarriage'),
  brakes: msg('Wheel brakes and air brakes of a jet (hold); dive brakes on or off'),
  view: msg('Cockpit or outside view'),
  look: msg('Look around (hold)'),
  track: msg('Look at the target (hold)'),
  hud: msg('Show or hide instruments'),
  mute: msg('Sound on or off'),
  bailOut: msg('Jump with the parachute'),
  fast: msg('Let time run faster (hold, away from the enemy)'),
  finish: msg('End a mission that is won; online, fly home from outside the battle'),
  copilot: msg('Land, or take off, by itself'),
  scores: msg('Table and radio calls of an online battle (hold)'),
  restart: msg('Start again'),
  pause: msg('Pause'),
};

const BY_CODE = new Map<string, Action>(
  (Object.keys(BINDINGS) as Action[]).flatMap((a) => BINDINGS[a].map((c) => [c, a] as const)),
);

/** Label of a physical key. */
export function keyLabel(code: string): string {
  const arrows: Record<string, string> = {
    ArrowUp: '↑',
    ArrowDown: '↓',
    ArrowLeft: '←',
    ArrowRight: '→',
    ShiftLeft: 'Shift',
    ShiftRight: 'Shift',
    Escape: 'Esc',
    NumpadEnter: 'Enter',
    Space: t('Space'),
  };
  return arrows[code] ?? code.replace(/^(Key|Digit)/, '');
}

export class Keys {
  private readonly held = new Set<Action>();
  private pressed: Action[] = [];
  private digits: number[] = [];
  /** Off while a menu is open. */
  enabled = false;
  /** Beside a panel only these work; the rest moves through its buttons. */
  only: readonly Action[] | null = null;

  constructor(target: Window) {
    target.addEventListener('keydown', (e) => {
      if (!this.enabled || e.ctrlKey || e.metaKey || e.altKey) return;
      const digit = /^(?:Digit|Numpad)([1-9])$/.exec(e.code)?.[1];
      if (digit && !e.repeat) this.digits.push(Number(digit));
      const action = BY_CODE.get(e.code);
      if (!action || (this.only && !this.only.includes(action))) return;
      e.preventDefault();
      if (!e.repeat) this.pressed.push(action);
      this.held.add(action);
    });
    target.addEventListener('keyup', (e) => {
      const action = BY_CODE.get(e.code);
      if (action) this.held.delete(action);
    });
    target.addEventListener('blur', () => this.clear());
  }

  isHeld(a: Action): boolean {
    return this.held.has(a);
  }

  /** −1, 0 or 1 from a pair of keys. */
  axis(negative: Action, positive: Action): number {
    return (this.held.has(positive) ? 1 : 0) - (this.held.has(negative) ? 1 : 0);
  }

  takePressed(): Action[] {
    const p = this.pressed;
    this.pressed = [];
    return p;
  }

  /** Number keys pressed since the last time. */
  takeDigits(): number[] {
    const d = this.digits;
    this.digits = [];
    return d;
  }

  clear(): void {
    this.held.clear();
    this.digits = [];
    this.pressed = [];
  }
}
