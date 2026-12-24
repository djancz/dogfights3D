import type { MapSpec } from '../map.ts';

/** The Strait of Dover: Kent with its cliffs, the sea, and the French coast. */
export const DOVER: MapSpec = {
  id: 'dover',
  name: 'Strait of Dover',
  latitude: 51.03,
  longitude: 1.45,
  spacing: 42,
  columns: 2048,
  rows: 1536,
  places: [
    { name: 'Dover', kind: 'town', latitude: 51.129, longitude: 1.311 },
    { name: 'Folkestone', kind: 'town', latitude: 51.081, longitude: 1.166 },
    { name: 'Calais', kind: 'town', latitude: 50.951, longitude: 1.858 },
    { name: 'Hawkinge', kind: 'airfield', latitude: 51.112, longitude: 1.153 },
    { name: 'Manston', kind: 'airfield', latitude: 51.342, longitude: 1.346 },
    { name: 'Lympne', kind: 'airfield', latitude: 51.08, longitude: 1.013 },
    { name: 'Marck', kind: 'airfield', latitude: 50.962, longitude: 1.955 },
    { name: 'Swingate', kind: 'radar', latitude: 51.137, longitude: 1.3385 },
  ],
};
