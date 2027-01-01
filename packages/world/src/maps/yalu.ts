import type { FieldSpec } from '../fields.ts';
import type { MapSpec } from '../map-spec.ts';

const runway = (
  name: string,
  latitude: number,
  longitude: number,
  headingDeg: number,
): FieldSpec => ({
  name,
  side: 'axis',
  latitude,
  longitude,
  headingDeg,
  length: 2200,
  width: 160,
  surface: 'concrete',
});

/**
 * The mouth of the Yalu and the north-west of Korea, which the pilots of the Sabres called MiG
 * Alley. The river is the border: beyond it lies China.
 */
export const YALU: MapSpec = {
  id: 'yalu',
  name: 'MiG Alley',
  climate: 'temperate',
  paddies: true,
  // 18 September, when the rice begins to turn yellow.
  season: { day: 261, hours: { dawn: 6.2, morning: 9, noon: 12.5, evening: 17.6 } },
  latitude: 39.95,
  longitude: 124.85,
  spacing: 84,
  columns: 2048,
  rows: 1536,
  places: [
    { name: 'Antung', kind: 'town', latitude: 40.125, longitude: 124.39 },
    { name: 'Sinuiju', kind: 'town', latitude: 40.098, longitude: 124.4 },
    { name: 'Sonchon', kind: 'town', latitude: 39.803, longitude: 124.912 },
    { name: 'Chongju', kind: 'town', latitude: 39.693, longitude: 125.21 },
    { name: 'Sinanju', kind: 'town', latitude: 39.6, longitude: 125.6 },
    { name: 'Supung', kind: 'landmark', latitude: 40.4617, longitude: 124.9617 },
  ],
  fields: [runway('Langtou', 40.0253, 124.2861, 0), runway('Dadonggou', 39.875, 124.13, 0)],
  // The Sabres came from Kimpo and Suwon, more than two hundred kilometres to the south.
  homewardDeg: { allies: 165 },
};
