import type { Rng, Vec3 } from '@df3d/shared';
import type { FieldTask } from './airfield.ts';

export type BotMode = 'cruise' | 'attack' | 'evade' | 'extend' | 'home';

/** What a bot knows about another aircraft. */
export interface Contact {
  id: number;
  at: Vec3;
  velocity: Vec3;
  acceleration: Vec3;
  /** Time of the last sight. */
  seen: number;
}

/** Memory and character of a bot; plain data like the rest of a plane. */
export interface BotMind {
  skill: number;
  mode: BotMode;
  since: number;
  target: number;
  threat: number;
  contacts: Contact[];
  /** Slowly wandering error of the aim (rad), sideways and upwards. */
  aimError: { x: number; y: number };
  /** Time until which the trigger is held, and from which it may be pressed again. */
  fireUntil: number;
  fireAfter: number;
  /** Last time a good firing chance came up. */
  chance: number;
  side: 1 | -1;
  route: readonly Vec3[];
  leg: number;
  leader: number;
  slot: Vec3;
  /** When the pilot decided to jump; 0 = not yet. */
  jumpAt: number;
  /** Take-off or landing in progress. */
  task: FieldTask | null;
}

export function createMind(
  skill: number,
  route: readonly Vec3[],
  leader: number,
  slot: Vec3,
  rng: Rng,
): BotMind {
  return {
    skill,
    mode: 'cruise',
    since: 0,
    target: 0,
    threat: 0,
    contacts: [],
    aimError: { x: 0, y: 0 },
    fireUntil: 0,
    fireAfter: 0,
    chance: 0,
    side: rng.next() < 0.5 ? 1 : -1,
    route,
    leg: 0,
    leader,
    slot,
    jumpAt: 0,
    task: null,
  };
}
