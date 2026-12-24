import type { AircraftId, Side } from '@df3d/aircraft';
import type { Vec3 } from '@df3d/shared';
import type { FlightState, PilotCommand } from '../flight/index.ts';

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
  /** `flying`, `falling` = lost but still in the air, `gone` = hit the ground. */
  status: 'flying' | 'falling' | 'gone';
}

export interface Entry {
  side: Side;
  type: AircraftId;
  pilot: 'player' | 'bot';
  name?: string;
  position: Vec3;
  heading: number;
  speed: number;
}

/** What happened in a step, for sound, effects and messages. */
export type BattleEvent = { kind: 'crash'; plane: number; at: Vec3; water: boolean };
