import type { FieldSpec } from './fields.ts';

/** A real piece of land; its heights and land cover come from a baked file. */
export interface MapSpec {
  id: string;
  name: string;
  /** Centre of the map, which is the origin of the world. */
  latitude: number;
  longitude: number;
  /** Metres between two samples. */
  spacing: number;
  columns: number;
  rows: number;
  places: readonly {
    name: string;
    kind: 'town' | 'radar';
    latitude: number;
    longitude: number;
  }[];
  fields: readonly FieldSpec[];
}

/** What grows or stands on a sample. */
export const COVER = {
  water: 0,
  grass: 1,
  crops: 2,
  trees: 3,
  town: 4,
  bare: 5,
  marsh: 6,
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
