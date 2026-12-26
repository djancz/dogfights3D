import type { MapSpec } from '../map-spec.ts';

/**
 * The open sea by the Stewart Islands, an atoll east of the Solomons. The carriers of both sides fought
 * north of the islands in August 1942; here they are much closer to each other than they were.
 */
export const STEWART: MapSpec = {
  id: 'stewart',
  name: 'Stewart Islands',
  climate: 'tropical',
  // 24 August, the day of the battle.
  season: { day: 236, hours: { dawn: 6.6, morning: 8.6, noon: 12.5, evening: 17.3 } },
  latitude: -8.52,
  longitude: 162.74,
  spacing: 42,
  columns: 2048,
  rows: 1536,
  places: [{ name: 'Sikaiana', kind: 'landmark', latitude: -8.4, longitude: 162.9 }],
  // Truk lies in the north-west, Espiritu Santo in the south-east.
  homewardDeg: { axis: 325, allies: 145 },
  fields: [],
};
