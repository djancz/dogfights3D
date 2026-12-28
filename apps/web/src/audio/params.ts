import type { AircraftSpec } from '@df3d/aircraft';
import { clamp } from '@df3d/shared';

/** Numbers behind the sounds, kept apart from the browser's audio so they can be tested. */
export const SPEED_OF_SOUND = 340;

/** Turns of the crankshaft pair per second: the lowest tone in the sound of an engine. */
export const engineTone = (rpm: number): number => Math.max(rpm, 200) / 120;

/** Strokes of the propeller blades per second. */
export const bladeTone = (rpm: number, { engine: e }: AircraftSpec): number =>
  e.kind === 'jet' ? 0 : (Math.max(rpm, 200) / 60) * e.propeller.gear * e.propeller.blades;

/** Whine (Hz) of a compressor at this share of its full speed. */
export const whine = (share: number): number => 900 + 1900 * clamp(share, 0, 1.1);

/** How fast the high tones fade, and how loud those between the strokes are. */
const TIMBRE = {
  vee: { bright: 1.15, rough: 0.13 },
  'inverted-vee': { bright: 1.45, rough: 0.13 },
  radial: { bright: 1.32, rough: 0.24 },
  inline: { bright: 1.45, rough: 0.13 },
  rotary: { bright: 1.3, rough: 0.13 },
  turbine: { bright: 1.6, rough: 0.1 },
} as const;

/**
 * Strength of the partials of the engine tone. A twelve-cylinder fires six times in a turn,
 * so every sixth partial stands out; the ones between make it rough. An inverted V with
 * long exhausts sounds duller than the Merlin with its short stubs. A double row of seven
 * cylinders gathers its exhaust in rings of unequal length, which makes it grumble. An odd number of
 * cylinders in one circle fires at every second one, evenly over two turns.
 */
export function partials(spec: AircraftSpec): Float32Array {
  const n = 64;
  const out = new Float32Array(n);
  // The blades of a compressor sing one note with a few above it.
  if (spec.engine.kind === 'jet') return Float32Array.of(0, 1, 0.3, 0.12, 0.2, 0.06);
  const { cylinders, layout } = spec.engine;
  // A turbine hums far below the drone of its propellers.
  if (layout === 'turbine') return Float32Array.of(0, 0.5, 0.2, 0.3, 0.1, 0.16, 0.05, 0.08);
  const circle = cylinders % 2 === 1;
  const strokes = circle ? cylinders : cylinders / 2;
  const { bright, rough } = TIMBRE[layout];
  for (let i = 1; i < n; i++) {
    const main = i % strokes === 0 ? 1 : i % (strokes / (circle ? 3 : 2)) === 0 ? 0.42 : rough;
    out[i] = (main * (0.75 + 0.5 * Math.abs(Math.sin(i * 2.3)))) / (i / strokes + 0.35) ** bright;
  }
  return out;
}

/** Change of pitch for a source that comes closer with this speed (m/s). */
export const doppler = (closing: number): number =>
  clamp(SPEED_OF_SOUND / (SPEED_OF_SOUND - clamp(closing, -300, 280)), 0.5, 3);

/** Loudness over the distance (m); 1 at the wing tip. */
export const fade = (distance: number): number =>
  1 / (1 + (Math.max(distance - 10, 0) / 38) ** 1.35);

/** Air swallows the high tones: cut-off frequency over the distance. */
export const airFilter = (distance: number): number =>
  clamp(16_000 / (1 + distance / 220), 300, 16_000);

/** Rush of air around the aircraft at an indicated speed (m/s) and sideslip (rad). */
export const windLoudness = (indicated: number, slip: number): number =>
  clamp((indicated / 190) ** 2.2 * (1 + 6 * Math.abs(slip)), 0, 1.4);

/** Sound takes its time: seconds until an event at this distance is heard. */
export const delayOf = (distance: number): number => Math.min(distance / SPEED_OF_SOUND, 8);
