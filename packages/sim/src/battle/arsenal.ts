import { MISSILES } from '@df3d/aircraft';
import type { Rng } from '@df3d/shared';
import type { Ground } from '@df3d/world';
import type { Sight } from './bot/perception.ts';
import { applyBlast } from './damage.ts';
import {
  believedGoal,
  closest,
  DECOY_LIFE,
  launch,
  look,
  passes,
  spent,
  stepDecoy,
  stepMissile,
  throwDecoys,
  type Decoy,
  type Missile,
} from './missiles.ts';
import { hears, paints, stepSensors } from './sensors.ts';
import type { BattleEvent, Plane } from './types.ts';

/** Seekers look around every so many steps. */
const SEEK_EVERY = 12;
/** A missile is not armed before it is this old (s). */
const ARMED = 0.6;

interface Scene {
  planes: readonly Plane[];
  ground: Ground;
  sight: Sight;
  rng: Rng;
  report: (e: BattleEvent) => void;
  /** Whom an explosion can still hurt. */
  present: (p: Plane) => boolean;
}

/** Guided missiles and decoys in the air, and the instruments that go with them. */
export class Arsenal {
  readonly missiles: Missile[] = [];
  readonly decoys: Decoy[] = [];
  private readonly scene: Scene;
  private next = 1;

  constructor(scene: Scene) {
    this.scene = scene;
  }

  /** Lets every seeker and radar look, and tells everybody who looks at him. */
  sense(dt: number): void {
    const { planes, sight } = this.scene;
    for (const p of planes) if (p.sensors) stepSensors(p, planes, sight, dt);
    for (const p of planes) {
      if (!p.sensors) continue;
      p.sensors.painted = planes.some((o) => o.team !== p.team && paints(o, p.id));
      p.sensors.chased = this.missiles.some((m) => hears(p, m));
    }
  }

  /** Missiles and decoys, one for each press of the button or one after the other while held. */
  arm(p: Plane, dt: number): void {
    const { rng, report } = this.scene;
    const s = p.sensors!;
    const c = p.command;
    s.pause = Math.max(0, s.pause - dt);
    s.decoyPause = Math.max(0, s.decoyPause - dt);
    if (c.cycle && !s.held.cycle) {
      s.chosen = (s.chosen + 1) % s.left.length;
      s.target = s.lock = 0;
    }
    if (c.launch && !s.held.launch) {
      const m = launch(p, this.next, report);
      if (m) {
        this.missiles.push(m);
        this.next++;
      }
    }
    if (c.decoy)
      for (const d of throwDecoys(p, this.next, rng)) {
        this.next = Math.max(this.next, d.id + 1);
        this.decoys.push(d);
        const { kind: decoy, at, velocity } = d;
        report({ kind: 'decoy', plane: p.id, decoy, at: { ...at }, velocity: { ...velocity } });
      }
    s.held.launch = c.launch;
    s.held.cycle = c.cycle;
  }

  step(tick: number, dt: number): void {
    const { decoys, missiles } = this;
    if (missiles.length + decoys.length === 0) return;
    const { planes, ground, sight, rng } = this.scene;
    for (let i = decoys.length - 1; i >= 0; i--) {
      const d = decoys[i]!;
      stepDecoy(d, dt);
      if (d.age > DECOY_LIFE[d.kind]) decoys.splice(i, 1);
    }
    for (let i = missiles.length - 1; i >= 0; i--) {
      const m = missiles[i]!;
      if ((tick + m.id) % SEEK_EVERY === 0) look(m, { planes, decoys, sight, rng });
      const q = m.target ? planes.find((p) => p.id === m.target) : undefined;
      const lure = m.fooled ? decoys.find((d) => d.id === m.fooled) : undefined;
      const goal = lure
        ? { position: lure.at, velocity: lure.velocity }
        : m.memory
          ? believedGoal(m)
          : (q?.flight ?? null);
      stepMissile(m, goal, dt);
      if (this.arrives(m, dt) || m.at.y < ground.height(m.at.x, m.at.z)) {
        missiles.splice(i, 1);
        this.burst(m, dt);
      } else if (spent(m)) missiles.splice(i, 1);
    }
  }

  /** Somebody of another team is so close that the fuse goes off. */
  private arrives(m: Missile, dt: number): boolean {
    const { fuse } = MISSILES[m.kind];
    if (m.age < ARMED) return false;
    return this.scene.planes.some((q) => {
      if (q.team === m.team || !this.scene.present(q)) return false;
      const gap = closest(m, q, dt);
      return gap < fuse && passes(m, q, gap);
    });
  }

  private burst(m: Missile, dt: number): void {
    const { planes, ground, rng, report, present } = this.scene;
    const { blast } = MISSILES[m.kind];
    const h = ground.height(m.at.x, m.at.z);
    const surface = m.at.y > h + 8 ? 'air' : ground.isWater(m.at.x, m.at.z) ? 'water' : 'land';
    const at = { ...m.at };
    report({ kind: 'blast', cause: 'missile', at, radius: blast.radius, surface });
    const by = planes.find((p) => p.id === m.by);
    for (const p of planes) {
      if (!present(p)) continue;
      const gap = closest(m, p, dt);
      if (gap >= blast.radius) continue;
      const amount = blast.damage * (0.06 + (1 - gap / blast.radius) ** 2);
      if (by && by.team !== p.team) by.hits++;
      applyBlast(p, amount, m.by, rng, report);
    }
  }
}
