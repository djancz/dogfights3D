import { AIRCRAFT, BOMBS } from '@df3d/aircraft';
import { clamp, length, normalize, rotate, vec, type Vec3 } from '@df3d/shared';
import type { Thing } from '../things.ts';
import { meetingPoint } from '../torpedo.ts';
import type { Plane } from '../types.ts';
import type { Surroundings } from './fighter.ts';
import type { Attack } from './mind.ts';

const AHEAD = vec(0, 0, -1);
/** From this far (m) beside the way of the ship a run begins, a little ahead of it. */
const ABEAM = 3600;
const LEAD = 900;
/** The torpedo goes when it has so far (m) to run. */
const RUN = { most: 1050, least: 420 };
/** Fastest (m/s) on the way to it, unless the torpedo asks for less. */
const CRUISE = 105;
/** How far (rad) and how fast (rad/s) a run weaves to spoil the aim of the guns, until this far before the drop. */
const WEAVE = { wide: 0.3, quick: 0.9, until: 350 };
/** Seconds of flying straight away low over the water afterwards. */
const AWAY = 16;

/**
 * Brings a torpedo to a ship: to a place abeam of it, down over the water, then straight at the point
 * where torpedo and ship will meet. Low and slow, as the torpedo asks for it.
 */
export function torpedoRun(p: Plane, a: Attack, t: Thing, s: Surroundings): Vec3 {
  const { position, velocity } = p.flight;
  const c = p.command;
  const { height, fastest } = BOMBS[AIRCRAFT[p.type].bombs!.bomb].torpedo!;
  const low = Math.max(height * 0.62, 26);
  const flat = Math.max(Math.hypot(velocity.x, velocity.z), 1);
  const over = position.y - s.ground.height(position.x, position.z);
  const nose = Math.asin(clamp(rotate(vec(), p.flight.attitude, AHEAD).y, -1, 1));
  /**
   * Towards a place, at a height that is reached gently. The path is held, not the nose: with a
   * torpedo on board that points well above it, and there is no height to spare.
   */
  const to = (x: number, z: number, high: number, steepest = 0.3): Vec3 => {
    const dx = x - position.x;
    const dz = z - position.z;
    const away = Math.max(Math.hypot(dx, dz), 1);
    // The closer the water, the more gently down.
    const wanted = clamp((high - over) / 420, -Math.min(steepest, 0.03 + over / 2200), 0.2);
    // Nobody waits for the water: up as soon as it comes too close.
    const soon = over + velocity.y * 2.5;
    const rise = nose + (soon < 9 ? 0.16 : 1.4 * (wanted - velocity.y / flat));
    return normalize(vec(), vec(dx / away, clamp(rise, -0.5, 0.45), dz / away));
  };

  if (a.stage === 'away') {
    c.throttle = 1;
    const missed = p.bombs > 0;
    if (s.now - a.since > AWAY)
      if (missed) a.stage = 'approach';
      else a.runs = -1;
    // Past the ship and out, as low as it goes; for another run there has to be room to turn.
    return to(position.x + velocity.x * 10, position.z + velocity.z * 10, missed ? 160 : 35);
  }

  const speed = Math.max(length(t.velocity), 0.1);
  const way = speed > 0.5 ? { x: t.velocity.x / speed, z: t.velocity.z / speed } : { x: 0, z: -1 };
  const rx = position.x - t.position.x;
  const rz = position.z - t.position.z;
  const aside = -rx * way.z + rz * way.x;
  const away = Math.hypot(rx, rz);

  if (a.stage === 'approach') {
    const side = aside >= 0 ? 1 : -1;
    const time = away / flat;
    const x = t.position.x + t.velocity.x * time - way.z * side * ABEAM + way.x * LEAD;
    const z = t.position.z + t.velocity.z * time + way.x * side * ABEAM + way.z * LEAD;
    const there = Math.hypot(x - position.x, z - position.z);
    const abeam = Math.abs(aside) > 0.62 * away && away < ABEAM * 1.35;
    if (there < 700 || (abeam && away > 2300)) {
      a.stage = 'dive';
      a.since = s.now;
    }
    // Heavy as it is, it gathers speed on the way down.
    const most = there < 6000 ? Math.min(CRUISE, fastest * 1.05) : CRUISE;
    c.throttle = clamp(0.92 - (flat - most) * 0.04, 0, 0.92);
    return to(x, z, clamp(there * 0.05, 110, 900), 0.14);
  }

  // The run: down to the height of the drop, no faster than the torpedo bears.
  const meet = meetingPoint(p, t);
  c.throttle = clamp(0.62 + (fastest * 0.92 - flat) * 0.05, 0, 1);
  // The wheels are the only brakes there are.
  c.gear = flat > fastest * 0.98 && over > 14;
  if (!meet) return to(t.position.x, t.position.z, low * 2);
  const x = meet.at.x + a.bias.x * 0.35;
  const z = meet.at.z + a.bias.y * 0.35;
  const off = Math.abs(
    Math.atan2(
      velocity.x * (z - position.z) - velocity.z * (x - position.x),
      velocity.x * (x - position.x) + velocity.z * (z - position.z),
    ),
  );
  const good = off < 0.03 && over < height * 0.9 && flat < fastest && velocity.y > -5;
  if (meet.run < RUN.most && good) c.dropBomb = true;
  if (c.dropBomb || meet.run < RUN.least) {
    // Gone, or too close to be right any more: past the ship, and in that case round again.
    a.stage = 'away';
    a.since = s.now;
  }
  c.effort = 0.6;
  const weaves = meet.run > RUN.most + WEAVE.until;
  const sway = weaves ? WEAVE.wide * Math.sin(s.now * WEAVE.quick + p.id) : 0;
  const dx = x - position.x;
  const dz = z - position.z;
  return to(
    position.x + dx - dz * sway,
    position.z + dz + dx * sway,
    weaves ? low + 30 : low,
    0.22,
  );
}
