import { density, onField, type Field, type Ground } from '@df3d/world';
import { stallSpeed, type Airframe } from '../flight/index.ts';
import type { Plane } from './types.ts';

/** Rise of the glide path over a deck, measured on the deck, which sails away from it. */
export const DECK_GLIDE = 0.1;

/**
 * What the officer with the paddles shows to whoever comes in to land. `roger`: go on like that;
 * `cut`: close the throttle now; `off`: go round again.
 */
export type Signal = 'roger' | 'high' | 'low' | 'left' | 'right' | 'fast' | 'slow' | 'cut' | 'off';

/** The wire everybody aims at. */
export const wireOf = (f: Field): number => {
  const { wires } = f.deck!;
  return wires[Math.min(2, wires.length - 1)] ?? 0;
};

/** The deck of the own side, if it is still there. */
export const deckFor = (p: Plane, ground: Ground): Field | null =>
  ground.deckAt
    ? (ground.fields.find((f) => f.deck && f.side === p.side && f.length > 0) ?? null)
    : null;

/** The signal for an aircraft behind the ship with its wheels down; null when it is not on its way in. */
export function signalFor(p: Plane, f: Field, frame: Airframe): Signal | null {
  const { position, velocity, burden, gear } = p.flight;
  if (p.grounded || gear < 0.5) return null;
  const { along, across } = onField(f, position.x, position.z);
  const left = wireOf(f) - along;
  if (left < 25 || left > 1300 || Math.abs(across) > 60 + left * 0.35) return null;
  const sin = Math.sin(f.heading);
  const cos = Math.cos(f.heading);
  const closing = velocity.x * sin - velocity.z * cos;
  if (closing < 15) return null;
  const high = position.y - f.y - frame.gear.standing;
  const off = high - left * DECK_GLIDE;
  const speed = Math.hypot(velocity.x, velocity.y, velocity.z);
  const share = speed / stallSpeed(frame, density(position.y), burden.mass);
  const over = along > -f.length / 2 - 12;
  if (left < 210) {
    const bad = Math.abs(across) > f.width * 0.36 || off < -5.5 || off > 10 || share > 1.42;
    if (bad) return 'off';
    if (over && high < 9) return 'cut';
  }
  const room = 2.2 + left * 0.022;
  if (off < -room) return 'low';
  if (off > room * 1.4) return 'high';
  if (Math.abs(across) > 2.6 + left * 0.025) return across > 0 ? 'left' : 'right';
  if (share < 0.97) return 'slow';
  if (share > 1.24) return 'fast';
  return 'roger';
}
