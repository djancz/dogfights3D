import type { Year } from './types.ts';

/**
 * How the fights of a time differ in size from those of 1940. Bots, starting places and circuits of
 * an airfield are measured with it; the flight model never looks at it.
 */
export interface Era {
  /** Speeds. */
  pace: number;
  /** Distances and heights of a fight: turns grow with the square of the speed, guns do not. */
  reach: number;
  /** How far away an aircraft can be made out. */
  sight: number;
  /**
   * Share of the highest speed at which a pilot forgets everything else and ends a dive. Wings of
   * wood and fabric leave no room for less.
   */
  dive?: number;
  /** Heights (m) at which battles may be fought. */
  altitudes: readonly [number, number, number];
}

const SECOND_WAR: Era = { pace: 1, reach: 1, sight: 1, altitudes: [1000, 3000, 6000] };

const JETS: Era = { pace: 2.2, reach: 2.6, sight: 1.7, altitudes: [1000, 4000, 8000] };

/** The height of another year that stands in the same place of its list. */
export const altitudeIn = (year: Year, from: Year, altitude: number): number =>
  ERAS[year].altitudes[Math.max(0, ERAS[from].altitudes.indexOf(altitude))]!;

export const ERAS: Readonly<Record<Year, Era>> = {
  1918: { pace: 0.45, reach: 0.45, sight: 0.75, dive: 0.88, altitudes: [1000, 2500, 4000] },
  1940: SECOND_WAR,
  // The Zero reaches its highest speed sooner than anybody else, and its ailerons are stiff by then.
  1942: { ...SECOND_WAR, dive: 0.85 },
  1944: SECOND_WAR,
  1952: { pace: 1.55, reach: 1.5, sight: 1.25, altitudes: [2000, 5000, 9000] },
  1961: { pace: 1.6, reach: 2, sight: 1.6, altitudes: [3000, 7000, 11_000] },
  1989: JETS,
  2020: JETS,
};
