import type { AircraftId, BombId, MissileId, Role, Side, WeaponId } from '@df3d/aircraft';
import type { Vec3 } from '@df3d/shared';
import type { FlightState, Part, PilotCommand } from '../flight/index.ts';
import type { BotMind, Lookout, Orders } from './bot/mind.ts';
import type { Special } from './bombs.ts';
import type { Damage } from './damage.ts';
import type { Decoy } from './missiles.ts';
import type { Sensors } from './sensors.ts';

/** One aircraft taking part in a battle. */
export interface Plane {
  id: number;
  /** Whose aircraft it is: its livery, and the airfields where it is at home. */
  side: Side;
  /** Whom its pilot fights for: everybody of another team is an enemy. */
  team: number;
  type: AircraftId;
  /** `player`: commands come from outside; `bot`: the simulation flies it. */
  pilot: 'player' | 'bot';
  name: string;
  /** Aircraft with the same group belong together in a mission; empty = none. */
  group: string;
  flight: FlightState;
  command: PilotCommand;
  /**
   * `flying`, also while it rolls on a strip; `falling` = lost but still in the air; `down` =
   * stands on the ground for good; `gone` = nothing left of it.
   */
  status: 'flying' | 'falling' | 'down' | 'gone';
  /** Shot down, crashed or given up; a landing at home is not a loss. */
  lost: boolean;
  /** The pilot left it under a parachute. */
  jumped: boolean;
  /** On the ground since the last touchdown, and seconds it has been standing still. */
  grounded: boolean;
  still: number;
  damage: Damage;
  /** Rounds left and time to the next shot of every gun, then of every turret. */
  rounds: number[];
  cooldown: number[];
  /** Bombs still on board, how many hang there after a visit home, and seconds until the next. */
  bombs: number;
  load: number;
  bombPause: number;
  /** Those are nuclear, and set to this power; null = the usual ones. */
  special: Special | null;
  /** Missiles, decoys and what the instruments tell; null without them. */
  sensors: Sensors | null;
  /** Gets no missiles, at home neither. */
  unarmed: boolean;
  victories: number;
  /** Things on the ground and at sea destroyed by this aircraft. */
  destroyed: number;
  shots: number;
  hits: number;
  mind: BotMind | null;
  /** Mans the turrets of a player's aircraft; a bot does it with its own mind. */
  gunner: Lookout | null;
}

/** Teams of a battle between the two sides. */
export const TEAM: Readonly<Record<Side, number>> = { allies: 1, axis: 2 };

export interface Entry {
  side: Side;
  /** Left out: the team of the side. */
  team?: number;
  type: AircraftId;
  pilot: 'player' | 'bot';
  name?: string;
  group?: string;
  position: Vec3;
  heading: number;
  speed: number;
  /** Bots, and the gunner behind a player: 0 = first week at the front, 1 = ace. */
  skill?: number;
  /** Bots fly this route; bombers keep to it. */
  route?: readonly Vec3[];
  /** Bots: the route is flown once, and at its end they leave the battle. */
  leaves?: boolean;
  /** Bots: their strip or ship is not on this map, so they go home over its edge. */
  afar?: boolean;
  /** Bots: the enemies they would rather attack, and the only ones they attack unprovoked. */
  prefer?: Role;
  only?: Role;
  /** Bots: index of the entry they follow, and their place beside it. */
  leader?: number;
  /** Takes off with bombs, if the type can carry any. */
  bombs?: boolean;
  /** Takes off with this nuclear bomb instead, if the type was made to carry it. */
  special?: Special | null;
  /** Carries no missiles, only its guns and decoys. */
  unarmed?: boolean;
  /** Bots: what they are sent to attack. */
  orders?: Orders;
  /** Starts parked on a strip instead of in the air; position, heading and speed do not count. */
  parked?: { field: string; slot: number };
}

export type BlastPlace = 'air' | 'land' | 'water';

/** What happened in a step, for sound, effects, messages and score. */
export type BattleEvent =
  /** `velocity` only for guns that somebody turns; the others shoot along the nose. */
  | { kind: 'shot'; plane: number; weapon: WeaponId; at: Vec3; velocity: Vec3 | null }
  | { kind: 'hit'; plane: number; by: number; weapon: WeaponId; module: string; at: Vec3 }
  | { kind: 'fire'; plane: number }
  | { kind: 'break'; plane: number; part: Part; at: Vec3 }
  | { kind: 'lost'; plane: number; by: number; at: Vec3 }
  | { kind: 'bailout'; plane: number; at: Vec3; velocity: Vec3 }
  | { kind: 'strike'; thing: number; by: number; weapon: WeaponId; at: Vec3 }
  | { kind: 'gunfire'; thing: number; at: Vec3 }
  /** `kt`: power of a nuclear bomb, 0 for all others. */
  | { kind: 'bomb'; plane: number; at: Vec3; kt: number }
  /** A torpedo meets the water: it runs, or it has broken up. */
  | { kind: 'plunge'; by: number; runs: boolean; at: Vec3 }
  | { kind: 'launch'; plane: number; missile: MissileId; target: number; at: Vec3 }
  | { kind: 'decoy'; plane: number; decoy: Decoy['kind']; at: Vec3; velocity: Vec3 }
  /** Something went up: a bomb, a flak shell, or what was hit. */
  | {
      kind: 'blast';
      cause: 'bomb' | 'flak' | 'thing' | 'missile';
      at: Vec3;
      radius: number;
      surface: BlastPlace;
    }
  /** A nuclear bomb went off; `height` over the ground below. */
  | { kind: 'burst'; by: number; bomb: BombId; kt: number; at: Vec3; height: number }
  /** Its shock wave has reached an aircraft, with this overpressure as a share of the air around. */
  | { kind: 'shock'; plane: number; by: number; share: number; from: Vec3 }
  | { kind: 'destroyed'; thing: number; by: number; at: Vec3 }
  | { kind: 'away'; thing: number }
  /** Flew off the battlefield, unharmed enough to get home. */
  | { kind: 'left'; plane: number }
  | { kind: 'touchdown'; plane: number; at: Vec3; sink: number; belly: boolean }
  | { kind: 'serviced'; plane: number; field: string }
  | { kind: 'splash'; at: Vec3; water: boolean; weapon: WeaponId }
  | { kind: 'crash'; plane: number; at: Vec3; water: boolean };
