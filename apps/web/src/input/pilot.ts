import { clamp, moveTowards } from '@df3d/shared';
import { idleCommand, type PilotCommand } from '@df3d/sim';
import type { AimFrame } from '../game/aim-frame.ts';
import type { Settings } from '../game/settings.ts';
import type { Keys } from './keys.ts';
import type { Mouse } from './mouse.ts';
import type { Pad } from './pad.ts';

/** Radians per pixel of mouse travel at sensitivity 1. */
const MOUSE_RATE = 0.0016;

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
] as const;
export type PilotButton = (typeof BUTTONS)[number];

/** Reads all input devices and writes the command of the player. */
export class PilotInput {
  readonly command: PilotCommand = idleCommand();
  /** `mouse`: the nose follows the aim; `stick`: keys or a controller fly. */
  scheme: 'mouse' | 'stick' = 'mouse';
  zoom = false;
  /** The player wants time to run faster. */
  fast = false;
  /** The air brakes stay open until the key is pressed again. */
  diving = false;
  looking = false;
  tracking = false;
  look = { x: 0, y: 0 };
  private readonly keys: Keys;
  private readonly mouse: Mouse;
  private readonly pad: Pad;
  /** Seconds for which the button that changes to another missile still counts as pressed. */
  private changing = 0;
  private keyPitch = 0;
  private keyRoll = 0;

  constructor(keys: Keys, mouse: Mouse, pad: Pad) {
    this.keys = keys;
    this.mouse = mouse;
    this.pad = pad;
  }

  /**
   * Starts anew; `parked` = on the wheels with the throttle closed. Wheels that are `fixed` need no
   * lever: it would only keep the hook down and the dive brakes shut after the start.
   */
  reset(parked: boolean, fixed = false): void {
    const gear = parked && !fixed;
    Object.assign(this.command, idleCommand(), { gear, throttle: parked ? 0 : 1 });
    this.look = { x: 0, y: 0 };
    this.diving = false;
    this.keys.clear();
    this.mouse.take();
  }

  /** Changes to the next kind of missile, from a button that does something else as well. */
  nextMissile(): void {
    this.changing = 0.06;
  }

  update(dt: number, aim: AimFrame, settings: Settings): PilotButton[] {
    const { keys, mouse, command } = this;
    const buttons: PilotButton[] = [];
    for (const a of keys.takePressed())
      if ((BUTTONS as readonly string[]).includes(a)) buttons.push(a as PilotButton);

    const pad = this.pad.read(navigator.getGamepads?.() ?? []);
    if (pad) buttons.push(...pad.pressed);
    const m = mouse.take();
    const moved = Math.abs(m.dx) + Math.abs(m.dy) > 0;

    // Keys ramp up, so a tap is a small correction.
    const upDown = keys.axis('noseDown', 'noseUp') * (settings.invertKeys ? -1 : 1);
    this.keyPitch = moveTowards(this.keyPitch, upDown, dt * (upDown === 0 ? 8 : 3.2));
    const side = keys.axis('rollLeft', 'rollRight');
    this.keyRoll = moveTowards(this.keyRoll, side, dt * (side === 0 ? 9 : 4.5));

    if (pad?.touched || upDown !== 0) this.scheme = 'stick';
    else if (moved && mouse.locked) this.scheme = 'mouse';

    this.looking = keys.isHeld('look') || Math.abs(pad?.lookX ?? 0) + Math.abs(pad?.lookY ?? 0) > 0;
    this.fast = keys.isHeld('fast');
    this.tracking = keys.isHeld('track') || (pad?.track ?? false);
    this.zoom = mouse.zoom || (pad?.zoom ?? false);
    const rate = MOUSE_RATE * settings.mouseSensitivity * (this.zoom ? 0.45 : 1);
    const dx = m.dx * rate;
    const dy = m.dy * rate * (settings.invertMouse ? -1 : 1);
    if (keys.isHeld('look')) {
      this.look.x = clamp(this.look.x + dx * 1.6, -Math.PI, Math.PI);
      this.look.y = clamp(this.look.y - dy * 1.6, -1.3, 1.3);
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
    command.pitch = clamp(this.keyPitch + padPitch, -1, 1);
    command.roll = clamp(this.keyRoll + (pad?.roll ?? 0), -1, 1);
    command.yaw = clamp(keys.axis('rudderLeft', 'rudderRight') + (pad?.yaw ?? 0), -1, 1);
    const throttle = keys.axis('throttleDown', 'throttleUp') * 0.7 + (pad?.throttle ?? 0) * 0.7;
    command.throttle = clamp(command.throttle + throttle * dt - m.wheel * 0.05, 0, 1);
    command.boost = keys.isHeld('boost') || (pad?.boost ?? false);
    if (command.boost) command.throttle = 1;
    command.brakes = this.diving || keys.isHeld('brakes') || (pad?.brakes ?? false);
    if (keys.isHeld('bailOut')) command.bailOut = true;
    const fire = mouse.fire || keys.isHeld('fire') || (pad?.fire ?? false);
    command.firePrimary = fire;
    command.fireSecondary = fire;
    command.dropBomb = keys.isHeld('bomb') || mouse.release || (pad?.bomb ?? false);
    command.launch = command.dropBomb;
    command.cycle = keys.isHeld('cycle') || this.changing > 0;
    this.changing = Math.max(0, this.changing - dt);
    command.decoy = keys.isHeld('decoy') || (pad?.decoy ?? false);
    return buttons;
  }
}
