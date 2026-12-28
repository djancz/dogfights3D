import type { MapSpec } from '../map-spec.ts';

/**
 * Novaya Zemlya, two mountainous islands between the Barents and the Kara Sea. Nobody lived on its
 * northern test range when the largest bombs were tried there. The map is larger than all others.
 */
export const NOVAYA: MapSpec = {
  id: 'novaya',
  name: 'Novaya Zemlya',
  climate: 'arctic',
  // 1 October: the first snow lies, and the sun does not rise higher than fourteen degrees.
  season: { day: 274, hours: { dawn: 8, morning: 9.2, noon: 12, evening: 16 } },
  latitude: 72.72,
  longitude: 54,
  spacing: 168,
  columns: 1536,
  rows: 2048,
  places: [
    { name: 'Belushya Guba', kind: 'town', latitude: 71.538, longitude: 52.343 },
    { name: 'Severny', kind: 'town', latitude: 73.387, longitude: 54.735 },
    { name: 'Sukhoy Nos', kind: 'landmark', latitude: 73.8, longitude: 54.95 },
    { name: 'Matochkin Strait', kind: 'landmark', latitude: 73.29, longitude: 55.4 },
  ],
  fields: [
    {
      name: 'Rogachevo',
      side: 'axis',
      latitude: 71.617,
      longitude: 52.4781,
      headingDeg: 3,
      length: 2800,
      width: 200,
      surface: 'concrete',
    },
  ],
  // The bombers of the Strategic Air Command would have come over the Pole.
  homewardDeg: { allies: 335 },
};
