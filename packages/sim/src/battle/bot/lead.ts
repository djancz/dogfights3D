import { sub } from '@df3d/shared';
import type { Plane } from '../types.ts';
import type { BotMind } from './mind.ts';

const leads = (p: Plane | undefined): boolean => p?.status === 'flying' && p.mind?.mode !== 'home';

/**
 * Whom a bot follows. When the leader is lost or turns home, the next in line takes over the
 * route where it was, and the others close up on him.
 */
export function leaderOf(mind: BotMind, planes: readonly Plane[]): Plane | null {
  if (mind.leader === 0) return null;
  const leader = planes.find((o) => o.id === mind.leader);
  if (leader && leads(leader)) {
    if (leader.mind) mind.leg = leader.mind.leg;
    return leader;
  }
  const old = mind.leader;
  const line = planes.filter((o) => o.mind?.leader === old && leads(o));
  const next = line.shift();
  if (!next?.mind) {
    mind.leader = 0;
    return null;
  }
  next.mind.leader = 0;
  for (const { mind: m } of line) {
    m!.leader = next.id;
    sub(m!.slot, m!.slot, next.mind.slot);
  }
  return mind.leader === next.id ? next : null;
}
