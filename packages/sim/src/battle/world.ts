import { AIRCRAFT } from '@df3d/aircraft';
import { fromHeading, quat, rotate, vec } from '@df3d/shared';
import type { Ground } from '@df3d/world';
import {
  buildAirframe,
  createFlight,
  idleCommand,
  stepControls,
  stepFlight,
  type Airframe,
  type PilotCommand,
} from '../flight/index.ts';
import type { BattleEvent, Entry, Plane } from './types.ts';

export const TICK_RATE = 120;
export const TICK = 1 / TICK_RATE;

export interface WorldSetup {
  seed: number;
  ground: Ground;
  entries: readonly Entry[];
}

/** A battle: advances only by `step`, and depends only on its setup and the commands. */
export class World {
  readonly ground: Ground;
  readonly planes: Plane[] = [];
  tick = 0;
  private readonly frames = new Map<string, Airframe>();
  private events: BattleEvent[] = [];
  private nextId = 1;

  constructor(setup: WorldSetup) {
    this.ground = setup.ground;
    for (const e of setup.entries) this.enter(e);
  }

  get time(): number {
    return this.tick * TICK;
  }

  frame(plane: Plane): Airframe {
    let f = this.frames.get(plane.type);
    if (!f) this.frames.set(plane.type, (f = buildAirframe(AIRCRAFT[plane.type])));
    return f;
  }

  enter(e: Entry): Plane {
    const attitude = fromHeading(quat(), e.heading);
    const velocity = rotate(vec(), attitude, vec(0, 0, -e.speed));
    const spec = AIRCRAFT[e.type];
    const plane: Plane = {
      id: this.nextId++,
      side: e.side,
      type: e.type,
      pilot: e.pilot,
      name: e.name ?? spec.shortName,
      flight: createFlight(e.type, e.position, velocity, attitude, spec.mass.fuel),
      command: idleCommand(),
      status: 'flying',
    };
    this.planes.push(plane);
    return plane;
  }

  plane(id: number): Plane | undefined {
    return this.planes.find((p) => p.id === id);
  }

  /** Sets what a player does from the next step on. */
  command(id: number, command: PilotCommand): void {
    const p = this.plane(id);
    if (p && p.pilot === 'player') p.command = command;
  }

  step(): void {
    this.tick++;
    for (const p of this.planes) {
      if (p.status === 'gone') continue;
      const frame = this.frame(p);
      stepControls(p.flight, frame, p.command, TICK);
      stepFlight(p.flight, frame, TICK);
      this.meetGround(p);
    }
  }

  drainEvents(): BattleEvent[] {
    const e = this.events;
    this.events = [];
    return e;
  }

  private meetGround(p: Plane): void {
    const at = p.flight.position;
    const surface = this.ground.height(at.x, at.z);
    if (at.y > surface + 0.8) return;
    at.y = surface;
    p.status = 'gone';
    this.events.push({
      kind: 'crash',
      plane: p.id,
      at: { ...at },
      water: this.ground.isWater(at.x, at.z),
    });
  }
}
