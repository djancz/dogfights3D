import type { Vec3 } from '@df3d/shared';

const DEG = Math.PI / 180;

/** Direction to the sun: day of the year, local solar time in hours, latitude in degrees. */
export function sunDirection(day: number, hour: number, latitude: number): Vec3 {
  const declination = -23.44 * DEG * Math.cos(((2 * Math.PI) / 365) * (day + 10));
  const angle = (hour - 12) * 15 * DEG;
  const lat = latitude * DEG;
  const up =
    Math.sin(lat) * Math.sin(declination) + Math.cos(lat) * Math.cos(declination) * Math.cos(angle);
  const east = -Math.cos(declination) * Math.sin(angle);
  const north =
    Math.cos(lat) * Math.sin(declination) - Math.sin(lat) * Math.cos(declination) * Math.cos(angle);
  return { x: east, y: up, z: -north };
}

export type DayTime = 'dawn' | 'morning' | 'noon' | 'evening';

/** Local solar hours of the battles in August. */
export const DAY_TIMES: Record<DayTime, number> = {
  dawn: 5.4,
  morning: 8.5,
  noon: 12.5,
  evening: 18.3,
};

/** 15 August, the height of the battle over Kent. */
export const AUGUST_15 = 227;
