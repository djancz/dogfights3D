import type { MapId } from './map-spec.ts';

/** Which side flies from an airfield. */
export type Owner = 'allies' | 'axis';

/** Turf, or a runway in the middle of the strip: of rolled gravel and steel mats, or of concrete. */
export type Surface = 'grass' | 'gravel' | 'concrete';

/** A strip level enough to fly from. */
export interface Field {
  name: string;
  side: Owner;
  surface: Surface;
  /** Middle of the strip, and the direction it runs in (0 = north, π/2 = east). */
  x: number;
  y: number;
  z: number;
  heading: number;
  length: number;
  width: number;
  /** Rise per metre along the heading and to the right of it. */
  along: number;
  across: number;
}

/** What the simulation needs to know about the land. */
export interface Ground {
  /** The map it belongs to; none for the level land of tests. */
  readonly map?: MapId;
  /** Height of land or water in metres; never below 0. */
  height(x: number, z: number): number;
  isWater(x: number, z: number): boolean;
  /** Woods and houses: nothing rolls through them. */
  isBlocked(x: number, z: number): boolean;
  fields: readonly Field[];
  /** Heading (rad) in which a side without an airfield leaves the battlefield. */
  readonly homeward?: Partial<Record<Owner, number>>;
  /** Half size of the playable area, centred on the origin. */
  halfWidth: number;
  halfDepth: number;
}

/** Level land without borders. */
export const LEVEL_GROUND: Ground = {
  height: () => 0,
  isWater: () => false,
  isBlocked: () => false,
  fields: [],
  halfWidth: Infinity,
  halfDepth: Infinity,
};

/** Nothing below but air, for flight tests at any height. */
export const OPEN_AIR: Ground = { ...LEVEL_GROUND, height: () => -1e6 };

/** Place on a strip: metres along its heading and to the right of it, from the middle. */
export function onField(f: Field, x: number, z: number): { along: number; across: number } {
  const sin = Math.sin(f.heading);
  const cos = Math.cos(f.heading);
  const dx = x - f.x;
  const dz = z - f.z;
  return { along: dx * sin - dz * cos, across: dx * cos + dz * sin };
}

/** World position of a place on a strip. */
export function fromField(
  f: Field,
  along: number,
  across: number,
): { x: number; y: number; z: number } {
  const sin = Math.sin(f.heading);
  const cos = Math.cos(f.heading);
  return {
    x: f.x + along * sin + across * cos,
    y: f.y + along * f.along + across * f.across,
    z: f.z - along * cos + across * sin,
  };
}

/** The strip under a point, with a margin around it, or null. */
export function fieldAt(ground: Ground, x: number, z: number, margin = 60): Field | null {
  for (const f of ground.fields) {
    const p = onField(f, x, z);
    if (Math.abs(p.along) < f.length / 2 + margin && Math.abs(p.across) < f.width / 2 + margin)
      return f;
  }
  return null;
}
