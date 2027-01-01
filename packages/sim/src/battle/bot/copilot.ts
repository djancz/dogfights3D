import { AIRCRAFT } from '@df3d/aircraft';
import { clamp, createRng, dot, normalize, rotate, vec, type Rng, type Vec3 } from '@df3d/shared';
import { onField, type Ground } from '@df3d/world';
import { buildAirframe, type Airframe, type PilotCommand } from '../../flight/index.ts';
import { groundSpeed, homeField, running } from '../landing.ts';
import type { Plane } from '../types.ts';
import { headHome, leaveFrom, useField, type FieldTask } from './airfield.ts';
import type { Surroundings } from './fighter.ts';
import { createMind, type BotMind } from './mind.ts';
import { nearEdge } from './safety.ts';

/** What he sees of a battle; it is there in the page and also ahead of a server. */
export type Scene = Pick<Surroundings, 'now' | 'planes' | 'ground' | 'things'>;

/** Seconds of standing still after which the job is done. */
const PARKED = 1.5;
/** Speed (m/s) at which he turns around on a strip; any slower the wheels are not steered yet. */
const TAXI = 7.5;

const noseOf = (p: Plane): Vec3 => rotate(vec(), p.flight.attitude, vec(0, 0, -1));

/**
 * The way back along the strip for an aircraft that has rolled too far to take off ahead; null where
 * nobody can turn, as on a deck.
 */
function wayBack(p: Plane, ground: Ground): Vec3 | null {
  const f = homeField(p, ground);
  if (!f || f.deck) return null;
  const { x, z } = p.flight.position;
  const back = onField(f, x, z).along > 0 ? -1 : 1;
  return vec(Math.sin(f.heading) * back, 0, -Math.cos(f.heading) * back);
}

/** The side of the strip with more room: the way to it leads over the middle. */
function roomier(p: Plane, ground: Ground): number {
  const f = homeField(p, ground);
  return f && onField(f, p.flight.position.x, p.flight.position.z).across > 0 ? -1 : 1;
}

/** Where to steer while turning to `back` by way of one side of the strip. */
function roundTo(back: Vec3, side: number, p: Plane, ground: Ground): Vec3 {
  const f = homeField(p, ground);
  if (!f || dot(noseOf(p), back) > 0.2) return back;
  const [x, z] = [Math.cos(f.heading) * side, Math.sin(f.heading) * side];
  return normalize(vec(), vec(back.x + x, 0, back.z + z));
}

/**
 * Lands an aircraft for its player, or takes off with it: a bot that only writes commands. The
 * aircraft itself stays untouched, so whoever flies can hand over and take back at any moment, and a
 * server sees nothing but the usual commands.
 */
export class Copilot {
  private job: 'home' | 'leave' | null = null;
  private mind: BotMind | null = null;
  private plane = 0;
  /** The side by way of which he turns around; 0 before he does. */
  private side = 0;
  private frame: Airframe | null = null;
  private readonly rng: Rng = createRng(1);

  /** What he is doing: on his way home, or taking off. */
  get busy(): 'home' | 'leave' | null {
    return this.job;
  }

  /** What he could do now: nothing without a strip of the own side, or without an engine. */
  offers(p: Plane, ground: Ground, now: number): 'home' | 'leave' | null {
    if (p.status !== 'flying' || !running(p)) return null;
    if (p.grounded) return leaveFrom(p, ground, now) || wayBack(p, ground) ? 'leave' : null;
    return headHome(p, ground) ? 'home' : null;
  }

  /** Takes over; false when there is nothing he could do. */
  take(p: Plane, ground: Ground, now: number): boolean {
    this.job = this.offers(p, ground, now);
    if (!this.job) return false;
    this.plane = p.id;
    this.side = 0;
    this.frame = buildAirframe(AIRCRAFT[p.type]);
    this.mind = createMind(0.9, [], 0, vec(), this.rng);
    this.mind.mode = this.job === 'home' ? 'home' : 'cruise';
    this.mind.task = this.job === 'home' ? headHome(p, ground) : leaveFrom(p, ground, now);
    return true;
  }

  release(): void {
    this.job = this.mind = null;
  }

  /** Writes the next command. Returns false when he has finished, or cannot go on. */
  step(p: Plane, c: PilotCommand, scene: Scene): boolean {
    const { job, mind, frame } = this;
    if (!job || !mind || !frame) return false;
    if (p.id !== this.plane || p.status !== 'flying') return this.end();
    if (p.grounded && mind.task?.stage === 'rolling' && p.still > PARKED) return this.end();
    // He sits in the same aircraft, but the orders he gives are only written down.
    const self: Plane = { ...p, command: c, mind };
    const s: Surroundings = {
      ...scene,
      planes: scene.planes.map((o) => (o === p ? self : o)),
      rng: this.rng,
      missiles: [],
      sight: { sun: vec(0, 1, 0), clear: () => 1 },
    };
    if (job === 'home') mind.task ??= headHome(p, scene.ground);
    if (job === 'leave' && !mind.task) {
      const back = p.grounded ? wayBack(p, scene.ground) : null;
      if (!back) return this.end();
      if (dot(noseOf(p), back) < 0.96) return this.turn(p, c, back, scene.ground);
      mind.task = leaveFrom(p, scene.ground, scene.now);
    }
    if (!mind.task) return this.end();
    const flies = useField(self, mind, s, frame);
    if (job === 'leave') return flies || this.end();
    // After a wire missed the hook he is in the air again without a task, and comes around once more.
    if (!flies && c.aim === null) c.aim = noseOf(p);
    if (nearEdge(scene.ground, p.flight.position) && c.aim) {
      const { x, z } = p.flight.position;
      const out = c.aim.x * x + c.aim.z * z > 0;
      if (out && isOutbound(mind.task)) c.aim = inward(x, z);
    }
    return true;
  }

  /** Rolls slowly around until the nose points back along the strip. */
  private turn(p: Plane, c: PilotCommand, back: Vec3, ground: Ground): true {
    c.mode = 'assisted';
    c.pitch = c.roll = c.yaw = 0;
    c.boost = c.brakes = c.flaps = false;
    c.gear = true;
    this.side ||= roomier(p, ground);
    c.aim = roundTo(back, this.side, p, ground);
    c.throttle = clamp(0.3 + (TAXI - groundSpeed(p, ground)) * 0.08, 0, 0.6);
    return true;
  }

  private end(): false {
    this.release();
    return false;
  }
}

const isOutbound = (t: FieldTask | null): boolean => t?.stage === 'outbound';
const inward = (x: number, z: number) => {
  const l = Math.hypot(x, z) || 1;
  return vec(-x / l, 0.02, -z / l);
};
