import { AIRCRAFT } from '@df3d/aircraft';
import { distance, vec, type Vec3 } from '@df3d/shared';
import { speedOfSound, type Ground } from '@df3d/world';
import { burstHeight, fall, impactPoint, type Bomb } from './bombs.ts';
import { isHeavy } from './bot/safety.ts';
import { coolDistance, overpressure, safeDistance, SHAKEN, type Burst } from './nuke.ts';
import type { Plane } from './types.ts';

/** What a crew has to know about a nuclear bomb that falls, or about a wave that comes after it. */
export interface Warning {
  /** Seconds until the bomb goes off; negative: it has, and this many seconds ago. */
  burst: number;
  /** Seconds until the wave gets here, counted from now. */
  wave: number;
  /** Metres from the middle now, where the wave will catch up, and where that is harmless. */
  away: number;
  caught: number;
  safe: number;
  /** Metres from the middle when the bomb goes off, and where its flash does no harm; 0 after that. */
  flash: number;
  cool: number;
  kt: number;
  /** Where it goes off, or has gone off. */
  from: Vec3;
}

/** So far (m) from an explosion of this power an aircraft at its height comes to no harm. */
const safeFrom = ({ type, flight }: Plane, kt: number): number =>
  safeDistance(kt, flight.position.y, isHeavy(AIRCRAFT[type]));

/** Where a falling nuclear bomb will go off, and in how many seconds. */
export function burstOf(b: Bomb, ground: Ground): { at: Vec3; time: number } {
  const at = { ...b.at };
  const velocity = { ...b.velocity };
  const over = burstHeight(b.kind);
  const step = 1 / 5;
  let time = 0;
  while (time < 500 && at.y > ground.height(at.x, at.z) + over) {
    fall(b.kind, at, velocity, step, b.age + time);
    time += step;
  }
  return { at, time };
}

/** An aircraft that goes on as it does, and a wave that begins after `time` seconds. */
function meet(
  p: Plane,
  at: Vec3,
  time: number,
  radius: number,
): { wave: number; caught: number; flash: number } {
  const { position: o, velocity: v } = p.flight;
  const sound = speedOfSound((at.y + o.y) / 2) * 1.02;
  const place = vec(o.x + v.x * time, o.y, o.z + v.z * time);
  const flash = radius > 0 ? 0 : distance(place, at);
  let seconds = time;
  // The wave gains on it by little; a few rounds are enough to find where it does.
  for (let i = 0; i < 40; i++) {
    place.x = o.x + v.x * seconds;
    place.y = o.y;
    place.z = o.z + v.z * seconds;
    const next = time + Math.max(0, distance(place, at) - radius) / sound;
    if (Math.abs(next - seconds) < 0.2) break;
    seconds = Math.min(next, 2000);
  }
  return { wave: seconds, caught: distance(place, at), flash };
}

/** What a bomb that goes off there after so many seconds means for somebody who flies straight on. */
function forecast(p: Plane, kt: number, at: Vec3, time: number): Warning {
  return {
    burst: time,
    away: distance(p.flight.position, at),
    safe: safeFrom(p, kt),
    cool: coolDistance(kt, isHeavy(AIRCRAFT[p.type])),
    kt,
    from: at,
    ...meet(p, at, time, 0),
  };
}

/** Whoever flies straight on comes to no harm. */
export const harmless = (w: Warning): boolean => w.caught >= w.safe && w.flash >= w.cool;

/** What would happen if the own nuclear bomb were dropped now; null = there is none. */
export function foresee(p: Plane, ground: Ground): Warning | null {
  if (!p.special || p.bombs === 0 || p.grounded) return null;
  const hit = impactPoint(p, ground);
  return hit && forecast(p, p.special.kt, hit.at, hit.time);
}

/** The most urgent warning for an aircraft; null when no bomb falls and no wave is on its way to it. */
export function warningFor(
  p: Plane,
  bombs: readonly Bomb[],
  bursts: readonly Burst[],
  ground: Ground,
): Warning | null {
  const { position } = p.flight;
  let first: Warning | null = null;
  const take = (w: Warning): void => {
    if (!first || w.wave < first.wave) first = w;
  };
  for (const b of bombs) {
    if (b.kt <= 0) continue;
    const { at, time } = burstOf(b, ground);
    take(forecast(p, b.kt, at, time));
  }
  for (const b of bursts) {
    const away = distance(position, b.at);
    if (b.struck.includes(p.id) || away < b.radius) continue;
    const { wave, caught, flash } = meet(p, b.at, 0, b.radius);
    if (overpressure(b.kt, caught, position.y) < SHAKEN * 0.2) continue;
    const safe = safeFrom(p, b.kt);
    take({ burst: -b.age, wave, away, caught, safe, flash, cool: 0, kt: b.kt, from: b.at });
  }
  return first;
}
