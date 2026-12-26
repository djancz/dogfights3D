import { eraOf } from '@df3d/aircraft';
import { vec } from '@df3d/shared';
import type { Plane, World } from '@df3d/sim';

/** A bot with nothing to do is told where the enemy is, as the display tells a player. */
export function guide(world: World, p: Plane, shown: ReadonlySet<string>): void {
  const { mind } = p;
  if (!mind || mind.mode !== 'cruise' || mind.attack) return;
  const { x, z } = p.flight.position;
  let least = Infinity;
  for (const q of world.planes) {
    if (!shown.has(q.group) || q.status !== 'flying') continue;
    const { position: at, velocity: v } = q.flight;
    const away = Math.hypot(at.x - x, at.z - z);
    if (away > least) continue;
    least = away;
    // Meets them on their way, a little higher.
    const { pace, reach } = eraOf(p.type);
    const time = away / (280 * pace);
    mind.route = [vec(at.x + v.x * time, at.y + 300 * reach, at.z + v.z * time)];
    mind.leg = 0;
  }
}
