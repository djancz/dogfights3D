import { AIRCRAFT, hasEmergency } from '@df3d/aircraft';
import { clamp, degToRad, normalize, vec, type Vec3 } from '@df3d/shared';
import type { Plane } from '../types.ts';
import { harmless, type Warning } from '../warning.ts';
import type { Surroundings } from './fighter.ts';
import type { BotMind } from './mind.ts';
import { avoidOthers, clearGround, isHeavy, stayInside } from './safety.ts';

/** Farther away than this many times the safe distance nobody needs to think of it. */
const FAR = 1.4;
/** So close (m) to the place below a giant flies on over it. */
const PASSES = 12_000;

/**
 * Remembers the place of a nuclear explosion that would do harm to a bot; null = there is none. A giant
 * loses more by turning around than it wins: as long as its way leads far enough it keeps to it.
 */
export function dread(p: Plane, mind: BotMind, w: Warning | null): void {
  const near = w !== null && w.away < FAR * w.safe;
  const goesOn = isHeavy(AIRCRAFT[p.type]) && w !== null && harmless(w);
  mind.dread = near && !goesOn ? w.from : null;
}

/** Away from the explosion as fast as it goes: nothing else matters before its wave has passed. */
export function flee(p: Plane, mind: BotMind, s: Surroundings): boolean {
  if (!mind.dread || p.grounded) return false;
  const { position: at, velocity: v } = p.flight;
  const c = p.command;
  c.mode = 'assisted';
  c.pitch = c.roll = c.yaw = 0;
  c.gear = c.flaps = c.brakes = false;
  c.firePrimary = c.fireSecondary = c.dropBomb = false;
  c.throttle = 1;
  c.boost = hasEmergency(AIRCRAFT[p.type]) && p.flight.heat < 0.95;
  c.effort = 0.8;
  const [dx, dz] = [at.x - mind.dread.x, at.z - mind.dread.z];
  const away = normalize(vec(), vec(dx, 0, dz));
  const level = normalize(vec(), vec(v.x, 0, v.z));
  // Whoever has dropped it is about to pass over the place, and gets away fastest on the other side.
  const past = away.x * level.x + away.z * level.z < 0 && Math.hypot(dx, dz) < PASSES;
  const aim = !isHeavy(AIRCRAFT[p.type]) ? away : past ? level : roundabout(away, level);
  c.aim = clearGround(p, s, avoidOthers(p, s, stayInside(p, s, aim)), mind.skill);
  return true;
}

/** A giant does not turn on the spot: it is led around, never told to go where its tail points. */
const WIDEST = degToRad(50);
export function roundabout(aim: Vec3, level: Vec3): Vec3 {
  const flat = Math.hypot(aim.x, aim.z);
  const side = level.x * aim.z - level.z * aim.x;
  const off = Math.atan2(side, level.x * aim.x + level.z * aim.z);
  if (Math.abs(off) < WIDEST) return aim;
  const a = clamp(off, -WIDEST, WIDEST);
  const [cos, sin] = [Math.cos(a) * flat, Math.sin(a) * flat];
  return vec(level.x * cos - level.z * sin, aim.y, level.x * sin + level.z * cos);
}
