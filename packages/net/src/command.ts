import { length, scale, type Vec3 } from '@df3d/shared';
import { idleCommand, type PilotCommand } from '@df3d/sim';
import { Reader, Writer } from './bytes.ts';

/** What a player does from a step on, until the next one of these. */
export interface TimedCommand {
  tick: number;
  command: PilotCommand;
}

/** First byte of the messages in a battle. */
export const COMMANDS = 1;
export const SNAPSHOT = 2;
const MOST = 32;
const STICK = 0x7fff;

export function writeCommands(list: readonly TimedCommand[]): Uint8Array {
  const w = new Writer(64);
  w.u8(COMMANDS);
  w.u8(list.length);
  for (const { tick, command: c } of list) {
    w.u32(tick);
    w.flags(
      c.mode === 'direct',
      c.aim !== null,
      c.boost,
      c.flaps,
      c.gear,
      c.brakes,
      c.firePrimary,
      c.fireSecondary,
    );
    w.flags(c.bailOut, c.dropBomb, c.launch, c.cycle, c.decoy);
    for (const v of [c.pitch, c.roll, c.yaw, c.effort, c.throttle]) w.i16(v * STICK);
    if (!c.aim) continue;
    w.f32(c.aim.x);
    w.f32(c.aim.y);
    w.f32(c.aim.z);
  }
  return w.done();
}

/**
 * Reads commands of a player. Sticks cannot leave their range, an aim that is no direction is
 * left out. Throws a RangeError when the message is cut off or too long.
 */
export function readCommands(bytes: Uint8Array): TimedCommand[] {
  const r = new Reader(bytes);
  if (r.u8() !== COMMANDS) throw new RangeError('not a command');
  const count = r.u8();
  if (count > MOST) throw new RangeError('too many commands');
  return Array.from({ length: count }, () => {
    const tick = r.u32();
    const on = r.flags();
    const more = r.flags();
    const stick = (least: number): number => Math.max(least, r.i16() / STICK);
    const command: PilotCommand = {
      ...idleCommand(),
      mode: on(0) ? 'direct' : 'assisted',
      boost: on(2),
      flaps: on(3),
      gear: on(4),
      brakes: on(5),
      firePrimary: on(6),
      fireSecondary: on(7),
      bailOut: more(0),
      dropBomb: more(1),
      launch: more(2),
      cycle: more(3),
      decoy: more(4),
      pitch: stick(-1),
      roll: stick(-1),
      yaw: stick(-1),
      effort: stick(0),
      throttle: stick(0),
    };
    if (on(1)) command.aim = direction({ x: r.f32(), y: r.f32(), z: r.f32() });
    return { tick, command };
  });
}

function direction(v: Vec3): Vec3 | null {
  const l = length(v);
  return l > 0.5 && l < 2 ? scale(v, v, 1 / l) : null;
}
