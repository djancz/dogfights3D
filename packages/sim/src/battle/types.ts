import type { AircraftId, Side, WeaponId } from '@df3d/aircraft';
import type { Vec3 } from '@df3d/shared';
import type { FlightState, Part, PilotCommand } from '../flight/index.ts';
import type { BotMind } from './bot/mind.ts';
import type { Damage } from './damage.ts';

/** One aircraft taking part in a battle. */
export interface Plane {
  id: number;
  side: Side;
  type: AircraftId;
  /** `player`: commands come from outside; `bot`: the simulation flies it. */
  pilot: 'player' | 'bot';
  name: string;
  flight: FlightState;
  command: PilotCommand;
  /** `flying`; `falling` = lost but still in the air; `gone` = on the ground or left. */
  status: 'flying' | 'falling' | 'gone';
  damage: Damage;
  /** Rounds left and time to the next shot of every gun, then of every turret. */
  rounds: number[];
  cooldown: number[];
  victories: number;
  shots: number;
  hits: number;
  mind: BotMind | null;
}

export interface Entry {
  side: Side;
  type: AircraftId;
  pilot: 'player' | 'bot';
  name?: string;
  position: Vec3;
  heading: number;
  speed: number;
  /** Bots: 0 = first week at the front, 1 = ace. */
  skill?: number;
  /** Bots fly this route; bombers keep to it. */
  route?: readonly Vec3[];
  /** Bots: index of the entry they follow, and their place beside it. */
  leader?: number;
}

/** What happened in a step, for sound, effects, messages and score. */
export type BattleEvent =
  | { kind: 'shot'; plane: number; weapon: WeaponId; at: Vec3 }
  | { kind: 'hit'; plane: number; by: number; weapon: WeaponId; module: string; at: Vec3 }
  | { kind: 'fire'; plane: number }
  | { kind: 'break'; plane: number; part: Part; at: Vec3 }
  | { kind: 'lost'; plane: number; by: number; at: Vec3 }
  | { kind: 'bailout'; plane: number; at: Vec3; velocity: Vec3 }
  | { kind: 'splash'; at: Vec3; water: boolean; weapon: WeaponId }
  | { kind: 'crash'; plane: number; at: Vec3; water: boolean };
