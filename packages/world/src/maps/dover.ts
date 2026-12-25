import type { FieldSpec } from '../fields.ts';
import type { Owner } from '../ground.ts';
import type { MapSpec } from '../map-spec.ts';

const strip = (
  name: string,
  side: Owner,
  latitude: number,
  longitude: number,
  headingDeg: number,
): FieldSpec => ({ name, side, latitude, longitude, headingDeg, length: 1000, width: 240 });

/** The Strait of Dover: Kent with its cliffs, the sea, and the French coast. */
export const DOVER: MapSpec = {
  id: 'dover',
  name: 'Strait of Dover',
  climate: 'temperate',
  // 15 August, the height of the battle over Kent.
  season: { day: 227, hours: { dawn: 5.4, morning: 8.5, noon: 12.5, evening: 18.3 } },
  latitude: 51.03,
  longitude: 1.45,
  spacing: 42,
  columns: 2048,
  rows: 1536,
  places: [
    { name: 'Dover', kind: 'town', latitude: 51.129, longitude: 1.311 },
    { name: 'Folkestone', kind: 'town', latitude: 51.081, longitude: 1.166 },
    { name: 'Calais', kind: 'town', latitude: 50.951, longitude: 1.858 },
    { name: 'Swingate', kind: 'radar', latitude: 51.137, longitude: 1.3385 },
  ],
  // Grass fields of the time. The strips lie on the most level ground within 600 m of the real
  // places; their length and direction follow the land, not a plan of the airfield.
  fields: [
    strip('Hawkinge', 'allies', 51.1179, 1.1499, 60),
    strip('Lympne', 'allies', 51.0806, 1.0136, 150),
    strip('Marck', 'axis', 50.9606, 1.9514, 60),
    strip('Saint-Inglevert', 'axis', 50.8851, 1.7376, 150),
  ],
};
