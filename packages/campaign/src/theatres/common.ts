import type { Side, TargetId } from '@df3d/aircraft';
import { vec } from '@df3d/shared';
import type { Placement } from '@df3d/sim';
import { fromField, toWorld, type Field, type Ground, type MapSpec } from '@df3d/world';

/** What stands and sails on a battlefield in every battle. */
export interface TheatreOptions {
  /** Anti-aircraft guns, on land and on the escorts of the convoy. */
  guns: boolean;
  convoy: boolean;
}

/** What a map needs besides land and sea to be fought over. */
export interface Theatre {
  /** Where quick battles are fought: metres from the middle of the map. */
  centre: { x: number; z: number };
  /** Where a free flight begins in the air. */
  tour: { x: number; y: number; z: number; heading: number };
  /** The group of things that bombers of each side come for. */
  prey: Readonly<Record<Side, string>>;
  things(ground: Ground, o: TheatreOptions): Placement[];
  /**
   * Where each side picks up its pilots, and how far around (m), when only one of them has
   * airfields on the map. Whoever comes down elsewhere is missing.
   */
  havens?: Readonly<Record<Side, readonly { x: number; z: number; within: number }[]>>;
  /** Whose ground a place is where a front runs across the map; else the nearest airfield tells. */
  holder?(at: { x: number; z: number }): Side;
}

/** Position of a place or an airfield of a map by its name. */
export function placeOn(map: MapSpec, name: string): { x: number; z: number } {
  const p = [...map.places, ...map.fields].find((q) => q.name === name);
  if (!p) throw new Error(`no ${name} on the map of ${map.name}`);
  return toWorld(map, p.latitude, p.longitude);
}

/** Places of the pens along a strip. */
export const PENS = [-250, 150, -205, 195, -160, 240] as const;

/** Where the middle of the first row of a convoy is, where it goes, and how fast (m/s). */
export interface Course {
  x: number;
  z: number;
  heading: number;
  speed: number;
}

/** A ship of a convoy, so many metres to the right of its middle and behind its first row. */
export function sailing(
  { x, z, heading, speed }: Course,
  side: Side,
  group: string,
  kind: TargetId,
  across: number,
  back: number,
): Placement {
  const sin = Math.sin(heading);
  const cos = Math.cos(heading);
  return {
    kind,
    side,
    group,
    position: vec(x + across * cos - back * sin, 0, z + across * sin + back * cos),
    heading,
    speed,
  };
}

/** Hangars, stores, vehicles and aircraft around a strip. */
export function airfield(
  f: Field,
  {
    hangars = [],
    planes = 6,
    parked = 'parkedPlane',
  }: { hangars?: readonly number[]; planes?: number; parked?: 'parkedPlane' | 'parkedJet' } = {},
): Placement[] {
  const edge = f.width / 2;
  const at = (kind: TargetId, along: number, across: number, turn = 0): Placement => {
    const p = fromField(f, along, across);
    return {
      kind,
      side: f.side,
      group: `field ${f.name}`,
      position: vec(p.x, 0, p.z),
      heading: f.heading + turn,
    };
  };
  return [
    ...hangars.map((a) => at('hangar', a, edge + 46, Math.PI)),
    at('fuelStore', 30, edge + 52, Math.PI / 2),
    at('truck', -20, edge + 14, 0.4),
    at('truck', -90, -edge - 14, 1.2),
    // They stand in the pens, nose to the strip.
    ...PENS.slice(0, planes).map((a) => at(parked, a, -edge - 26, Math.PI / 2)),
  ];
}

/** Aircraft lined up beside a strip, ready to go. */
export function lineUp(f: Field, planes: number): Placement[] {
  return Array.from({ length: planes }, (_, i) => {
    const p = fromField(f, 40 + i * 26, f.width / 2 + 12);
    return {
      kind: 'parkedPlane',
      side: f.side,
      group: 'line',
      position: { x: p.x, y: 0, z: p.z },
      heading: f.heading + Math.PI / 2,
    };
  });
}

/** Guns in a ring around a place: heavy ones close together, the others farther out. */
export function battery(
  side: Side,
  x: number,
  z: number,
  guns: readonly ('heavyGun' | 'mediumGun' | 'lightGun')[],
  group = 'guns',
): Placement[] {
  return guns.map((kind, i) => {
    const a = (i / guns.length) * Math.PI * 2 + x;
    const r = kind === 'heavyGun' ? 42 : 90;
    return {
      kind,
      side,
      group,
      position: vec(x + Math.cos(a) * r, 0, z + Math.sin(a) * r),
      heading: a,
    };
  });
}

/** Two pairs of guns at opposite corners of a strip. */
export function fieldGuns(f: Field): Placement[] {
  const a = fromField(f, -f.length / 2 - 40, f.width / 2 + 60);
  const b = fromField(f, f.length / 2 + 40, -f.width / 2 - 60);
  return [a, b].flatMap((p) =>
    battery(f.side, p.x, p.z, ['mediumGun', 'lightGun'], `guns ${f.name}`),
  );
}
