import type { FieldSpec } from './fields.ts';
import type { Owner } from './ground.ts';
import type { DayTime } from './sun.ts';
import type { Climate } from './weather.ts';

export type MapId = 'dover' | 'guadalcanal' | 'somme' | 'harz' | 'stewart' | 'yalu' | 'novaya';

/** Latitude and longitude. */
export type Spot = readonly [number, number];

/** A real piece of land; its heights and land cover come from a baked file. */
export interface MapSpec {
  id: MapId;
  name: string;
  /** Decides what grows there, what the coast looks like, and how clouds build up. */
  climate: Climate;
  /** Day of the year when the battles were fought, and the solar hours of the times of day. */
  season: { day: number; hours: Readonly<Record<DayTime, number>> };
  /** Centre of the map, which is the origin of the world. */
  latitude: number;
  longitude: number;
  /** Metres between two samples. */
  spacing: number;
  columns: number;
  rows: number;
  places: readonly {
    name: string;
    kind: 'town' | 'radar' | 'landmark';
    latitude: number;
    longitude: number;
  }[];
  fields: readonly FieldSpec[];
  /** Sides without an airfield here come from far away: the heading (degrees) of their way home. */
  homewardDeg?: Partial<Record<Owner, number>>;
  /** Rice on the plains: small wet fields between low banks in place of hedges. */
  paddies?: true;
  /** Towns have the size they have today. */
  modern?: true;
  /** The trenches between two armies, from one edge of the map to the other. */
  front?: {
    line: readonly Spot[];
    /** Metres on each side where shells have torn up the ground. */
    torn: number;
  };
  /** Outline of a battlefield of earlier years: craters under grass, villages gone, woods dead. */
  wasteland?: readonly Spot[];
}

/**
 * What grows or stands on a sample. In the tropics `crops` are plantations of coconut palms, in the
 * arctic they are glaciers.
 */
export const COVER = {
  water: 0,
  grass: 1,
  crops: 2,
  trees: 3,
  town: 4,
  bare: 5,
  marsh: 6,
  /** Torn up by shells. */
  waste: 7,
} as const;

const METRES_PER_DEGREE = 111_250;

/** World position of a place; the Earth is flat enough over a hundred kilometres. */
export function toWorld(m: MapSpec, latitude: number, longitude: number): { x: number; z: number } {
  return {
    x: (longitude - m.longitude) * METRES_PER_DEGREE * Math.cos((m.latitude * Math.PI) / 180),
    z: (m.latitude - latitude) * METRES_PER_DEGREE,
  };
}

export function toPlace(m: MapSpec, x: number, z: number): { latitude: number; longitude: number } {
  return {
    latitude: m.latitude - z / METRES_PER_DEGREE,
    longitude: m.longitude + x / (METRES_PER_DEGREE * Math.cos((m.latitude * Math.PI) / 180)),
  };
}
