import type { MapSpec } from '../map-spec.ts';

/** The north of Guadalcanal with its mountains, Ironbottom Sound, Savo, Tulagi and Florida. */
export const GUADALCANAL: MapSpec = {
  id: 'guadalcanal',
  name: 'Guadalcanal',
  climate: 'tropical',
  // 15 October, in the middle of the campaign. The sun rises and sets close to six o'clock.
  season: { day: 288, hours: { dawn: 6.4, morning: 8.5, noon: 12.5, evening: 17.4 } },
  latitude: -9.33,
  longitude: 160.03,
  spacing: 42,
  columns: 2048,
  rows: 1536,
  places: [
    { name: 'Lunga Point', kind: 'landmark', latitude: -9.4085, longitude: 160.036 },
    { name: 'Kukum', kind: 'landmark', latitude: -9.421, longitude: 160.022 },
    { name: 'Tenaru', kind: 'landmark', latitude: -9.419, longitude: 160.087 },
    { name: 'Tassafaronga', kind: 'landmark', latitude: -9.373, longitude: 159.873 },
    { name: 'Cape Esperance', kind: 'landmark', latitude: -9.247, longitude: 159.7 },
    { name: 'Savo', kind: 'landmark', latitude: -9.131, longitude: 159.818 },
    { name: 'Tulagi', kind: 'landmark', latitude: -9.103, longitude: 160.148 },
  ],
  // The Japanese came down from Rabaul, a thousand kilometres to the north-west.
  homewardDeg: { axis: 310 },
  // The direction is that of the runway which lies on the same place today. The place of Fighter
  // One is read from descriptions: about a mile east of Henderson Field, farther inland and parallel to it.
  fields: [
    {
      name: 'Henderson Field',
      side: 'allies',
      latitude: -9.4281,
      longitude: 160.0547,
      headingDeg: 68,
      length: 1160,
      width: 240,
      surface: 'gravel',
    },
    {
      name: 'Fighter One',
      side: 'allies',
      latitude: -9.4289,
      longitude: 160.0698,
      headingDeg: 68,
      length: 1400,
      width: 240,
    },
  ],
};
