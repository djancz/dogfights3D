import type { Role } from '@df3d/aircraft';
import type { Rng, Vec3 } from '@df3d/shared';
import type { FieldTask } from './airfield.ts';

/** What beginners, regulars, veterans and aces can do. */
export const SKILLS = [0.15, 0.45, 0.72, 0.95] as const;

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

/** An attack on things: `group` names them, see `Placement`. */
export interface Orders {
  group: string;
  /** `chase` is for things that fly, `torpedo` for ships. */
  how: 'dive' | 'level' | 'strafe' | 'chase' | 'torpedo';
  /** Runs against it after the bombs are gone. */
  runs?: number;
  /** Flies home when it is done, instead of joining the fight. */
  thenHome?: boolean;
}

/** An attack in progress. */
export interface Attack extends Orders {
  runs: number;
  thenHome: boolean;
  goal: number;
  stage: 'approach' | 'dive' | 'away';
  since: number;
  /** Last distance between the predicted impact and the target. */
  last: number;
  /** How far the aim had to be moved so far to bring the impact onto the target (m). */
  walked: { x: number; z: number };
  /** Error of the bomb aimer along and across the path (m). */
  bias: { x: number; y: number };
}

/** Somebody on board who keeps his eyes open. */
export interface Lookout {
  skill: number;
  mode: BotMode;
  target: number;
  threat: number;
  contacts: Contact[];
}

/** The gunner behind a player. */
export const createGunner = (skill: number): Lookout => ({
  skill,
  mode: 'cruise',
  target: 0,
  threat: 0,
  contacts: [],
});

/** Memory and character of a bot; plain data like the rest of a plane. */
export interface BotMind extends Lookout {
  since: number;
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
  leaves: boolean;
  /** Its own strip or ship is not on this map, so it goes home over the edge. */
  afar: boolean;
  /** `bomber` means whatever carries bombs for a living, dive bombers too. */
  prefer: Role | null;
  only: Role | null;
  /** Groups that matter most just now; whoever leads the mission changes them. */
  focus: ReadonlySet<string>;
  leader: number;
  slot: Vec3;
  /** When the pilot decided to jump; 0 = not yet. */
  jumpAt: number;
  /** Take-off or landing in progress. */
  task: FieldTask | null;
  /** Course (rad) to the open ground chosen for a landing without an engine. */
  meadow: number | null;
  /** Number of the missile whose smoke he has seen last, 0 = none so far. */
  smoke: number;
  attack: Attack | null;
  /** Place of a nuclear explosion to get away from. */
  dread: Vec3 | null;
}

/** Whether an aircraft is of the kind somebody is after. */
export const isKind = (role: Role, wanted: Role | null): boolean =>
  wanted !== null && (role === 'fighter') === (wanted === 'fighter');

/** Turns orders into an attack about to begin. */
export function takeOrders(o: Orders, skill: number, rng: Rng): Attack {
  const off = (1.15 - skill) * 95;
  return {
    ...o,
    runs: o.runs ?? (o.how === 'level' ? 0 : o.how === 'chase' ? Infinity : 2),
    thenHome: o.thenHome ?? false,
    goal: 0,
    stage: 'approach',
    since: 0,
    last: Infinity,
    walked: { x: 0, z: 0 },
    bias: { x: rng.range(-off, off), y: rng.range(-off, off) },
  };
}

const NOBODY: ReadonlySet<string> = new Set();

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
    leaves: false,
    afar: false,
    prefer: null,
    only: null,
    focus: NOBODY,
    leader,
    slot,
    jumpAt: 0,
    task: null,
    meadow: null,
    smoke: 0,
    attack: null,
    dread: null,
  };
}
