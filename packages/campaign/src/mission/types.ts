import type { AircraftId, Role, Side } from '@df3d/aircraft';
import type { Orders, Placement } from '@df3d/sim';
import type { DayTime, Ground, WeatherId } from '@df3d/world';

/** 0 = easy, 1 = medium, 2 = hard. */
export type Level = 0 | 1 | 2;
export const LEVELS: readonly Level[] = [0, 1, 2];

/** One number for every level of difficulty, or the same for all. */
export type Scaled = number | readonly [number, number, number];
export const scaled = (v: Scaled, level: Level): number => (typeof v === 'number' ? v : v[level]);

/** A place in the world; `y` is the height over the sea. */
export interface Spot {
  x: number;
  y: number;
  z: number;
}

/** A group of aircraft flying together. */
export interface FlightPlan {
  /** Tests, orders and marks speak of the whole group by this name. */
  group: string;
  side: Side;
  type: AircraftId;
  count: Scaled;
  /** 0…1 at medium difficulty; enemies get better and worse with the level. */
  skill: number;
  /** Where the leader enters. */
  at: Spot;
  route: readonly Spot[];
  speed?: number;
  /** Flies the route once and leaves the battlefield at its end. */
  leaves?: boolean;
  /** Stays with another group instead of flying the route. */
  escorts?: string;
  orders?: Orders;
  bombs?: boolean;
  /** Cameras hang where others have their missiles. */
  unarmed?: boolean;
  prefer?: Role;
  /** Attacks nobody else. */
  only?: Role;
  /** Name of the leader when he is somebody special, and his skill at every level. */
  ace?: { name: string; skill: number };
  /** Stands on this strip at first. */
  field?: string;
  /** Enters only when a trigger calls for it. */
  waits?: boolean;
}

/** The player and those who fly with him. The groups are called `player` and `wing`. */
export interface OwnFlight {
  type: AircraftId;
  wingmen: Scaled;
  /** Where they are in the air when the action begins, and what they look at. */
  at: Spot;
  heading: number;
  field: string;
  /** The mission begins on the ground, whatever the player prefers. */
  scramble?: boolean;
  /** After a take-off the action waits until they have most of the height of the meeting point. */
  high?: boolean;
  bombs?: boolean;
  /** What the others do, and what a bot in the seat of the player would do. */
  wing?: {
    orders?: Orders;
    prefer?: Role;
    only?: Role;
    bombs?: boolean;
    skill?: number;
    /** The group they look after, while the rest is up to the player. */
    against?: string;
  };
  duty?: { orders?: Orders; prefer?: Role; only?: Role };
}

/** Something that is true or not at a moment of the mission. */
export type Test =
  /** Seconds since the action began. */
  | { kind: 'after'; seconds: number }
  /** So many aircraft or things of a group are destroyed. */
  | { kind: 'destroyed'; group: string; count: Scaled }
  /** The player has shot down so many himself; players of a crew count together. */
  | { kind: 'victories'; count: Scaled }
  /** The bullets of the player have hit so often; players of a crew count together. */
  | { kind: 'hits'; count: Scaled }
  /** So many of a group got through: left the battlefield or reached the end of their way. */
  | { kind: 'through'; group: string; count: Scaled }
  /** Nobody of the group takes part any more: shot down, landed, on the way home, or gone. */
  | { kind: 'out'; group: string }
  /** The same, or all their bombs have fallen. */
  | { kind: 'spent'; group: string }
  /** Somebody of the group is closer than `within` metres to a place, seen from above. */
  | { kind: 'near'; group: string; at: { x: number; z: number }; within: number }
  /** The player stands on a strip of his side. */
  | { kind: 'landed' }
  | { kind: 'done'; goal: string }
  /** The inner test has been true for so many seconds. */
  | { kind: 'for'; seconds: number; test: Test }
  | { kind: 'not'; test: Test }
  | { kind: 'all'; of: readonly Test[] }
  | { kind: 'any'; of: readonly Test[] };

export interface Goal {
  id: string;
  text: string;
  /** Without it the mission is lost; the others only earn more points. */
  needed: boolean;
  done: Test;
  lost?: Test;
  /** Group whose losses are counted for the player to see: how many are gone, and how many may. */
  tally?: { group: string; of: Scaled };
  /** Groups worth a mark on the display while the goal is open. */
  shows?: readonly string[];
}

export interface Trigger {
  when: Test;
  radio?: { from: string; text: string };
  /** Groups that enter now. */
  enter?: readonly string[];
  /** New orders for a group. */
  orders?: { group: string; orders: Orders };
  /** Things of this group stop. */
  halt?: string;
  /** Everybody on the own side turns home as soon as nobody is after him. */
  recall?: boolean;
}

export interface Mission {
  id: string;
  title: string;
  /** Day of the mission, `1940-07-10`. */
  date: string;
  time: DayTime;
  weather: WeatherId;
  /** What the player reads before he takes off, by paragraphs, and what really happened. */
  briefing: readonly string[];
  history: string;
  own: OwnFlight;
  flights: readonly FlightPlan[];
  /** Ships sail in the Strait. */
  convoy?: boolean;
  things?(ground: Ground, level: Level): Placement[];
  goals: readonly Goal[];
  triggers: readonly Trigger[];
  /** Seconds after which it is too late for the goals that are still open. */
  limit: number;
  /** What the map of the briefing shows: its middle, its width, and names of places. */
  map: { x: number; z: number; width: number };
  marks: readonly { x: number; z: number; name: string }[];
}
