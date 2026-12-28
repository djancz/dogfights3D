import type { AircraftId, Role, Side, TargetId } from '@df3d/aircraft';
import type { Orders, Placement, Special } from '@df3d/sim';
import type { DayTime, Ground, MapId, WeatherId } from '@df3d/world';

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
  /** Nuclear bombs in place of the usual ones. */
  special?: Special;
  /** Cameras hang where others have their missiles. */
  unarmed?: boolean;
  prefer?: Role;
  /** Attacks nobody else. */
  only?: Role;
  /** Name of the leader when he is somebody special, and his skill at every level. */
  ace?: { name: string; skill: number };
  /** Stands on this strip at first. */
  field?: string;
  /** Came from somewhere beyond the map and goes back there: the strips here are not for it. */
  afar?: boolean;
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
  /**
   * Strip or ship they come from and land on. Those without one here begin in the air, and are home
   * once they have left the map on the side where home is.
   */
  field?: string;
  /** The mission begins on the ground, whatever the player prefers. */
  scramble?: boolean;
  /**
   * After a take-off they climb in circles, and the action waits until they have this share of the
   * height of the meeting point. Of those who scramble it does not wait.
   */
  high?: number;
  bombs?: boolean;
  /** A nuclear bomb for the player. */
  special?: Special;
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
  /** Way of a bot in the seat of the player, unless it is to stay where the action begins. */
  route?: readonly Spot[];
}

/** Something that is true or not at a moment of the mission. */
export type Test =
  /** Seconds since the action began. */
  | { kind: 'after'; seconds: number }
  /** So many aircraft or things of a group are destroyed. */
  | { kind: 'destroyed'; group: string; count: Scaled }
  /** A ship has taken this share of what sinks it, in hundredths. */
  | { kind: 'harmed'; group: string; share: Scaled }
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
  /** A nuclear bomb is on its way down. */
  | { kind: 'falling' }
  /** A nuclear bomb has gone off; with `over`, no farther than `within` metres from there. */
  | { kind: 'burst'; over?: { at: { x: number; z: number }; within: Scaled } }
  /** One has, and its wave has passed everybody of the group who is still in the air. */
  | { kind: 'passed'; group: string }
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
  /**
   * Group whose losses are counted for the player to see: how many are gone, and how many may. Of a
   * single ship the damage is shown instead, in hundredths of what sinks it.
   */
  tally?: { group: string; of: Scaled; share?: true };
  /** Groups worth a mark on the display while the goal is open. */
  shows?: readonly string[];
}

export interface Trigger {
  when: Test;
  /** `wing`: somebody of the own flight shows or says it, so nobody does once all of them are down. */
  radio?: { from: string; text: string; wing?: true };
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
  /** Where it takes place, unless that is the usual map of its year. */
  land?: MapId;
  /** Nobody has settled there yet: nothing stands on the map but what the mission brings. */
  bare?: boolean;
  /** The only enemy guns on land that are manned; left out: all of them. */
  manned?: readonly TargetId[];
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
