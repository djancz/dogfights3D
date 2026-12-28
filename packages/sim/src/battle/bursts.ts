import { AIRCRAFT, TARGETS } from '@df3d/aircraft';
import { addScaled, clamp, distance, normalize, sub, unrotate, vec, type Rng } from '@df3d/shared';
import type { Ground } from '@df3d/world';
import type { Bomb } from './bombs.ts';
import { isHeavy } from './bot/safety.ts';
import { applyBlast } from './damage.ts';
import {
  birth,
  brightest,
  catchesFire,
  givenOff,
  groundPressure,
  heatAt,
  HOT,
  overpressure,
  SHAKEN,
  SOAKS,
  spread,
  TORN,
  windBehind,
  withstands,
  type Burst,
} from './nuke.ts';
import type { Thing } from './things.ts';
import type { BattleEvent, Plane } from './types.ts';

/** A wave weaker than this (share of the pressure around) shakes nobody any more. */
const FAINT = 0.004;
/** Damage that ends an aircraft, in units of what its hull bears. */
const FATAL = 2.4;

interface Around {
  rng: Rng;
  report(e: BattleEvent): void;
  hurt(t: Thing, amount: number, by: number): void;
}

/**
 * Nuclear explosions of a battle. Their heat comes at once and for some seconds, their shock wave runs over
 * the land with its real speed and strikes everybody when it gets there.
 */
export class Bursts {
  readonly list: Burst[] = [];
  private readonly around: Around;
  private next = 1;

  constructor(around: Around) {
    this.around = around;
  }

  /** A bomb goes off where it is. */
  light(b: Bomb, ground: Ground): Burst {
    const at = { ...b.at };
    const burst: Burst = {
      id: this.next++,
      kind: b.kind,
      by: b.by,
      at,
      kt: b.kt,
      age: 0,
      radius: birth(b.kt),
      struck: [],
      heat: {},
    };
    this.list.push(burst);
    const height = Math.max(0, at.y - ground.height(at.x, at.z));
    this.around.report({ kind: 'burst', by: b.by, bomb: b.kind, kt: b.kt, at: { ...at }, height });
    return burst;
  }

  step(planes: readonly Plane[], things: readonly Thing[], dt: number): void {
    for (const b of this.list) {
      const before = b.age;
      const reached = b.radius;
      const faint = overpressure(b.kt, b.radius, 0) < FAINT;
      if (faint) b.age += dt;
      else spread(b, dt);
      const glows = before < 12 * brightest(b.kt);
      if (!glows && faint) continue;
      for (const p of planes) {
        if (p.status !== 'flying' && p.status !== 'falling') continue;
        const away = distance(b.at, p.flight.position);
        if (glows) this.scorch(b, p, away, givenOff(b.kt, b.age) - givenOff(b.kt, before));
        if (!faint && away <= b.radius && !b.struck.includes(p.id)) this.strike(b, p, away);
      }
      if (faint) continue;
      for (const t of things) {
        if (t.status !== 'whole' && t.status !== 'falling') continue;
        const away = distance(b.at, t.position);
        // The flash is there before the wave, but only the wave is looked for: nobody sees the difference.
        if (away > b.radius || away <= reached) continue;
        const heat = heatAt(b.kt, away);
        const share = groundPressure(b.kt, away, Math.max(0, b.at.y - t.position.y));
        if (share > withstands(t.kind) || heat > catchesFire(t.kind))
          this.around.hurt(t, TARGETS[t.kind].toughness * 2, b.by);
      }
    }
  }

  /** Heat burns the skin of whoever is too close to the flash. */
  private scorch(b: Burst, p: Plane, away: number, share: number): void {
    const heavy = isHeavy(AIRCRAFT[p.type]);
    const got = heatAt(b.kt, away) * share * (heavy ? SOAKS.heavy : SOAKS.fighter);
    const before = b.heat[p.id] ?? 0;
    const now = (b.heat[p.id] = before + got);
    const over = Math.max(0, now - HOT.bears) - Math.max(0, before - HOT.bears);
    if (over <= 0) return;
    const { body } = AIRCRAFT[p.type].toughness;
    const amount = (FATAL * body * over) / (HOT.burns - HOT.bears);
    applyBlast(p, amount, b.by, this.around.rng, this.around.report);
  }

  /** The wave passes: it bends what it does not break, and the wind behind it throws the aircraft about. */
  private strike(b: Burst, p: Plane, away: number): void {
    b.struck.push(p.id);
    const f = p.flight;
    const share = p.grounded
      ? groundPressure(b.kt, away, b.at.y - f.position.y)
      : overpressure(b.kt, away, f.position.y);
    if (share < FAINT) return;
    this.around.report({ kind: 'shock', plane: p.id, by: b.by, share, from: { ...b.at } });
    const heavy = isHeavy(AIRCRAFT[p.type]);
    const torn = heavy ? TORN.heavy : TORN.fighter;
    const k = Math.max(0, share - SHAKEN) / (torn - SHAKEN);
    if (k > 0) {
      const { body } = AIRCRAFT[p.type].toughness;
      applyBlast(p, FATAL * body * k * k, b.by, this.around.rng, this.around.report);
    }
    if (p.grounded) return;
    // The air moves away from the burst, so the aircraft flies through it as if it were thrown towards it.
    const way = normalize(vec(), sub(vec(), f.position, b.at));
    const wind = Math.min(windBehind(share, f.position.y), 90);
    addScaled(f.velocity, f.velocity, way, -0.65 * wind);
    const body = unrotate(vec(), f.attitude, way);
    const turn = (wind / (heavy ? 260 : 90)) * (0.8 + 0.4 * this.around.rng.next());
    f.rate.x += clamp(body.y * turn + 0.2 * turn, -1.5, 1.5);
    f.rate.y += clamp(-body.x * turn * 0.4, -0.6, 0.6);
    f.rate.z += clamp(body.x * turn, -1.5, 1.5);
  }
}
