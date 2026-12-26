import { AIRCRAFT } from '@df3d/aircraft';
import { length } from '@df3d/shared';
import { fieldAt, type Field, type Ground } from '@df3d/world';
import { intact } from '../flight/index.ts';
import { burdenOf } from './bombs.ts';
import { noDamage } from './damage.ts';
import { sensorsFor } from './sensors.ts';
import type { BattleEvent, Plane } from './types.ts';

type Report = (e: BattleEvent) => void;

/** Speed (m/s) at which the hull breaks up against the ground; flying fast makes it worse. */
const BREAK_UP = 7.5;
/** Seconds of standing still after which the ground crew has started, and is done. */
const CREW_STARTS = 3;
const CREW_DONE = 15;
/** An aircraft that cannot take off again is given up after this time. */
const GIVEN_UP = 2.5;

/** What the ground made of an aircraft that touches it. */
export type Contact = 'none' | 'rolling' | 'crash' | 'wreck';

/** Judges contact with the ground, does the damage of hard landings, and counts the time at rest. */
/** Pilots of 1918 have no parachute. */
export const mayJump = (p: Plane): boolean => AIRCRAFT[p.type].parachute ?? true;

export const running = ({ flight: s }: Plane): boolean =>
  s.health.engines.some((h) => h > 0.08) && s.fuel > 0;

export function meetGround(p: Plane, ground: Ground, report: Report, dt: number): Contact {
  const s = p.flight;
  const t = s.touch;
  const { x, y, z } = s.position;
  const touching = t.belly || t.wheels.some((w) => w > 0);
  if (!touching) {
    if (t.clearance > 8) p.grounded = false;
    p.still = 0;
    return y < ground.height(x, z) ? 'crash' : 'none';
  }
  const speed = length(s.velocity);
  if (p.status === 'falling' || ground.isWater(x, z)) return 'crash';
  if (ground.isBlocked(x, z) && speed > 9) return 'crash';
  if (t.blow + 0.04 * speed > BREAK_UP && t.blow > 1) return 'crash';

  const spec = AIRCRAFT[p.type];
  const hard = t.sink / spec.gear.sink - 1;
  if (hard > 0) p.damage.body += hard * spec.toughness.body * 0.5;
  if (t.belly) p.damage.body += (speed / 40) * spec.toughness.body * 0.05 * dt;
  if (!p.grounded) {
    p.grounded = true;
    report({
      kind: 'touchdown',
      plane: p.id,
      at: { x, y: y - t.clearance, z },
      sink: Math.max(t.sink, t.blow),
      belly: t.belly,
    });
  }
  p.still = speed < 0.6 ? p.still + dt : 0;
  const broken = t.belly || s.health.legs.some((l) => l <= 0);
  // A bot that glided down to a meadow stays there.
  const stranded = p.mind !== null && !mayJump(p) && !running(p);
  const dead = (stranded || s.health.engines.every((h) => h <= 0)) && homeField(p, ground) === null;
  return (broken || dead) && p.still > GIVEN_UP ? 'wreck' : 'rolling';
}

/** The strip of the own side an aircraft stands on. */
export function homeField(p: Plane, ground: Ground): Field | null {
  const f = fieldAt(ground, p.flight.position.x, p.flight.position.z);
  return f && f.side === p.side ? f : null;
}

/** How far the ground crew is, 0…1. */
export const serviceDone = (p: Plane): number =>
  Math.min(1, Math.max(0, (p.still - CREW_STARTS) / (CREW_DONE - CREW_STARTS)));

/** Standing at home with the throttle closed: mended, filled up and loaded again. */
export function service(p: Plane, ground: Ground, report: Report, dt: number): void {
  if (p.still === 0 || p.command.throttle > 0.1) {
    if (p.command.throttle > 0.1) p.still = Math.min(p.still, CREW_STARTS);
    return;
  }
  if (p.still < CREW_DONE || p.still - dt >= CREW_DONE) return;
  const field = homeField(p, ground);
  if (!field) return;
  const spec = AIRCRAFT[p.type];
  const engines = spec.engine.mounts.length;
  const s = p.flight;
  p.damage = noDamage(engines);
  s.health = intact(engines);
  s.fuel = spec.mass.fuel;
  s.coolant = 1;
  s.heat = Math.min(s.heat, 0.7);
  p.rounds = [...spec.guns, ...spec.turrets].map((g) => g.rounds);
  p.bombs = p.load;
  p.sensors = sensorsFor(spec, p.unarmed);
  s.burden = burdenOf(p);
  report({ kind: 'serviced', plane: p.id, field: field.name });
}
