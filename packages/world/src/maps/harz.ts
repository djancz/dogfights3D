import type { FieldSpec } from '../fields.ts';
import type { Owner } from '../ground.ts';
import type { MapSpec } from '../map-spec.ts';

const runway = (
  name: string,
  side: Owner,
  latitude: number,
  longitude: number,
  headingDeg: number,
): FieldSpec => ({
  name,
  side,
  latitude,
  longitude,
  headingDeg,
  length: 2400,
  width: 160,
  surface: 'concrete',
});

/**
 * The Harz mountains and the plain north of them, through which the border between the two German
 * states ran until 1990.
 */
export const HARZ: MapSpec = {
  id: 'harz',
  name: 'Harz',
  climate: 'temperate',
  modern: true,
  // 12 September.
  season: { day: 255, hours: { dawn: 6.1, morning: 9, noon: 12.5, evening: 17.8 } },
  latitude: 51.87,
  longitude: 10.6,
  spacing: 84,
  columns: 2048,
  rows: 1536,
  places: [
    { name: 'Braunschweig', kind: 'town', latitude: 52.264, longitude: 10.523 },
    { name: 'Magdeburg', kind: 'town', latitude: 52.13, longitude: 11.63 },
    { name: 'Göttingen', kind: 'town', latitude: 51.534, longitude: 9.935 },
    { name: 'Halberstadt', kind: 'town', latitude: 51.896, longitude: 11.047 },
    { name: 'Goslar', kind: 'town', latitude: 51.906, longitude: 10.429 },
    { name: 'Brocken', kind: 'landmark', latitude: 51.7991, longitude: 10.6156 },
    { name: 'Helmstedt', kind: 'landmark', latitude: 52.228, longitude: 11.01 },
  ],
  // Real airfields, but no fighters were based at the western ones: that they flew from there is part
  // of the story. All runways are given the same length.
  fields: [
    runway('Braunschweig-Waggum', 'allies', 52.3192, 10.5561, 85),
    runway('Hildesheim', 'allies', 52.1814, 9.9456, 75),
    runway('Cochstedt', 'axis', 51.8564, 11.4186, 80),
    runway('Allstedt', 'axis', 51.3806, 11.4467, 70),
  ],
};
