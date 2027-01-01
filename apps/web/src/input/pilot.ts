import { AIRCRAFT, hasEmergency } from '@df3d/aircraft';
import { clamp, moveTowards } from '@df3d/shared';
import { idleCommand, type PilotCommand, type Plane } from '@df3d/sim';
import type { AimFrame } from '../game/aim-frame.ts';
import type { Settings } from '../game/settings.ts';
import type { Keys } from './keys.ts';
import type { Mouse } from './mouse.ts';
import type { Pad } from './pad.ts';
import { LEVER_END, STOP, type Latch, type Touch } from './touch.ts';

/** Radians per pixel of mouse travel at sensitivity 1. */
export const MOUSE_RATE = 0.0016;
/** Radians per point of the page under a slow finger: the picture moves about as far as it does. */
export const TOUCH_RATE = 0.0026;
/** A mouse that is only touched moves less than this (pixels) in a moment. */
const SHOVE = 60;
/** Seconds a hand needs to come to rest after it has given the controls away. */
const LETS_GO = 0.7;

const BUTTONS = [
  'view',
  'flaps',
  'gear',
  'brakes',
  'hud',
  'mute',
  'pause',
  'restart',
  'finish',
  'copilot',
] as const;
export type PilotButton = (typeof BUTTONS)[number];

/** Reads all input devices and writes the command of the player. */
export class PilotInput {
  readonly command: PilotCommand = idleCommand();
  /** `mouse`: the nose follows the aim, which fingers move as well; `stick`: a stick or keys fly. */
  scheme: 'mouse' | 'stick' = 'mouse';
  zoom = false;
  /** The player wants time to run faster. */
  fast = false;
  /** The air brakes stay open until the key is pressed again. */
  diving = false;
  looking = false;
  tracking = false;
  /** Share of the way of a finger that the aim follows. */
  slow = 1;
  /** A finger moves the aim or rests on the trigger, and its way (points) since the last picture. */
  held = false;
  drag = { x: 0, y: 0 };
  /** The guns fire without a finger on the trigger. */
  trigger = false;
  /** Somebody has moved the controls since the last picture. */
  steered = false;
  private shoved = 0;
  private lettingGo = 0;
  look = { x: 0, y: 0 };
  private readonly keys: Keys;
  private readonly mouse: Mouse;
  private readonly pad: Pad;
  private readonly touch: Touch;
  /** Seconds for which the button that changes to another missile still counts as pressed. */
  private changing = 0;
  private keyPitch = 0;
  private keyRoll = 0;
  /** The throttle lever under a finger; past its stop it stays there and gives emergency power. */
  lever = 0;
  private most = LEVER_END;
  /** On its wheels: there the stick under a thumb steers. */
  private rolling = false;

  constructor(keys: Keys, mouse: Mouse, pad: Pad, touch: Touch) {
    this.keys = keys;
    this.mouse = mouse;
    this.pad = pad;
    this.touch = touch;
  }

  /** Tells what the aircraft of the player can do now. */
  aboard({ type, grounded }: Plane): void {
    this.rolling = grounded;
    this.most = hasEmergency(AIRCRAFT[type]) ? LEVER_END : 1;
  }

  get latched(): ReadonlySet<Latch> {
    return this.touch.latched;
  }

  /** The engine gives more for a while. */
  get emergency(): boolean {
    return this.most > 1;
  }

  /** The lever stands past its stop. */
  get forced(): boolean {
    return this.lever > STOP;
  }

  /**
   * Starts anew; `onWheels` = with the throttle closed, unless the aircraft `rolls` to take off
   * already. Wheels that are `fixed` need no lever: it would only keep the hook down and the dive
   * brakes shut after the start.
   */
  reset(onWheels: boolean, fixed = false, rolls = false): void {
    const gear = onWheels && !fixed;
    Object.assign(this.command, idleCommand(), { gear, throttle: onWheels && !rolls ? 0 : 1 });
    this.look = { x: 0, y: 0 };
    this.lever = this.command.throttle;
    this.diving = false;
    this.keys.clear();
    this.mouse.take();
    this.touch.clear();
    this.touch.latched.clear();
  }

  /**
   * The player has just given the controls away: neither what his hands still do nor what they did
   * before takes them back.
   */
  letGo(): void {
    this.lettingGo = LETS_GO;
    this.shoved = 0;
    this.steered = false;
  }

  /** Changes to the next kind of missile, from a button that does something else as well. */
  nextMissile(): void {
    this.changing = 0.06;
  }

  update(dt: number, aim: AimFrame, settings: Settings): PilotButton[] {
    const { keys, mouse, touch, command } = this;
    const buttons: PilotButton[] = [];
    for (const a of keys.takePressed())
      if ((BUTTONS as readonly string[]).includes(a)) buttons.push(a as PilotButton);

    const pad = this.pad.read(navigator.getGamepads?.() ?? []);
    if (pad) buttons.push(...pad.pressed);
    // Without the instructor nothing follows an aim: only a stick can fly then.
    touch.steering = settings.flying === 'direct' ? 'stick' : settings.touchSteering;
    const f = touch.read(dt);
    buttons.push(...f.taps);
    const m = mouse.take();
    const moved = Math.abs(m.dx) + Math.abs(m.dy) > 0;

    // Keys ramp up, so a tap is a small correction.
    const upDown = keys.axis('noseDown', 'noseUp') * (settings.invertKeys ? -1 : 1);
    this.keyPitch = moveTowards(this.keyPitch, upDown, dt * (upDown === 0 ? 8 : 3.2));
    const side = keys.axis('rollLeft', 'rollRight');
    this.keyRoll = moveTowards(this.keyRoll, side, dt * (side === 0 ? 9 : 4.5));

    const dragged = f.dx !== 0 || f.dy !== 0;
    this.held = touch.holds('steer') || touch.holds('fire');
    this.drag = { x: f.dx, y: settings.invertTouch ? -f.dy : f.dy };
    this.shoved = Math.max(0, this.shoved - 4 * SHOVE * dt);
    if (mouse.locked && !keys.isHeld('look') && this.lettingGo <= 0)
      this.shoved += Math.abs(m.dx) + Math.abs(m.dy);
    if (pad?.touched || upDown !== 0 || f.stick) this.scheme = 'stick';
    else if ((moved && mouse.locked) || dragged) this.scheme = 'mouse';

    this.looking =
      keys.isHeld('look') ||
      f.look !== null ||
      Math.abs(pad?.lookX ?? 0) + Math.abs(pad?.lookY ?? 0) > 0;
    this.fast = keys.isHeld('fast') || touch.latched.has('fast');
    this.tracking = keys.isHeld('track') || f.track || (pad?.track ?? false);
    this.zoom = mouse.zoom || touch.latched.has('zoom') || (pad?.zoom ?? false);
    const rate = MOUSE_RATE * settings.mouseSensitivity * (this.zoom ? 0.45 : 1);
    const dx = m.dx * rate;
    const dy = m.dy * rate * (settings.invertMouse ? -1 : 1);
    const finger = TOUCH_RATE * settings.touchSpeed * (this.zoom ? 0.45 : 1);
    // One hand looks around while the other one flies on.
    if (dragged)
      aim.turn(
        f.dx * finger * this.slow,
        f.dy * finger * this.slow * (settings.invertTouch ? 1 : -1),
      );
    if (keys.isHeld('look') || f.look) {
      const x = dx * 1.6 + (f.look?.dx ?? 0) * finger * 3;
      const y = dy * 1.6 + (f.look?.dy ?? 0) * finger * 2;
      this.look.x = clamp(this.look.x + x, -Math.PI, Math.PI);
      this.look.y = clamp(this.look.y - y, -1.3, 1.3);
    } else {
      const x = (pad?.lookX ?? 0) * 2.6;
      const y = (pad?.lookY ?? 0) * -1.2;
      const k = 1 - Math.exp(-9 * dt);
      this.look.x += (x - this.look.x) * k;
      this.look.y += (y - this.look.y) * k;
      if (this.scheme === 'mouse') aim.turn(dx, -dy);
    }

    command.mode = settings.flying;
    command.aim =
      this.scheme === 'mouse' && settings.flying === 'assisted' ? aim.direction() : null;
    const padPitch = (pad?.pitch ?? 0) * (settings.invertPad ? -1 : 1);
    const thumbPitch = (f.stick?.pitch ?? 0) * (settings.invertTouch ? -1 : 1);
    const thumbRoll = f.stick?.roll ?? 0;
    command.pitch = clamp(this.keyPitch + padPitch + thumbPitch, -1, 1);
    command.roll = clamp(this.keyRoll + (pad?.roll ?? 0) + thumbRoll, -1, 1);
    const rudder = keys.axis('rudderLeft', 'rudderRight') + (this.rolling ? thumbRoll : 0);
    command.yaw = clamp(rudder + (pad?.yaw ?? 0), -1, 1);
    const sticks = Math.abs(command.pitch) + Math.abs(command.roll) + Math.abs(command.yaw) > 0.1;
    const levers = f.throttle !== null || keys.axis('throttleDown', 'throttleUp') !== 0;
    const pressed = buttons.some((b) => b === 'gear' || b === 'flaps' || b === 'brakes');
    this.lettingGo -= dt;
    this.steered =
      this.lettingGo <= 0 && (dragged || this.shoved > SHOVE || sticks || levers || pressed);
    const throttle = keys.axis('throttleDown', 'throttleUp') * 0.7 + (pad?.throttle ?? 0) * 0.7;
    command.throttle = clamp(command.throttle + throttle * dt - m.wheel * 0.05, 0, 1);
    if (f.throttle !== null) {
      this.lever = f.throttle * this.most;
      command.throttle = Math.min(1, this.lever);
    } else if (!touch.holds('throttle') && (!this.forced || command.throttle < 1))
      this.lever = command.throttle;
    touch.level = this.lever / this.most;
    command.boost = keys.isHeld('boost') || (pad?.boost ?? false) || this.forced;
    if (command.boost) command.throttle = 1;
    // Else the wheels would stay locked after a landing.
    if (this.rolling) this.diving = false;
    command.brakes = this.diving || keys.isHeld('brakes') || (pad?.brakes ?? false);
    if (keys.isHeld('bailOut') || f.jump) command.bailOut = true;
    const fire =
      this.trigger || mouse.fire || f.fire || keys.isHeld('fire') || (pad?.fire ?? false);
    command.firePrimary = fire;
    command.fireSecondary = fire;
    command.dropBomb = keys.isHeld('bomb') || mouse.release || f.drop || (pad?.bomb ?? false);
    command.launch = command.dropBomb;
    command.cycle = keys.isHeld('cycle') || f.cycle || this.changing > 0;
    this.changing = Math.max(0, this.changing - dt);
    command.decoy = keys.isHeld('decoy') || f.decoy || (pad?.decoy ?? false);
    return buttons;
  }
}
