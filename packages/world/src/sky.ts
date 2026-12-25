import type { Vec3 } from '@df3d/shared';
import type { MapSpec } from './map-spec.ts';
import { sunDirection, type DayTime } from './sun.ts';
import { CloudField, WEATHERS, type WeatherId } from './weather.ts';

export interface Conditions {
  weather: WeatherId;
  time: DayTime;
}

export interface Sky {
  clouds: CloudField;
  /** Direction to the sun. */
  sun: Vec3;
}

const known = new Map<string, Sky>();

/** Sky over a map; the same choice gives the same clouds everywhere, so it is worked out once. */
export function skyOver(map: MapSpec, { weather, time }: Conditions): Sky {
  const key = `${map.id} ${weather} ${time}`;
  let s = known.get(key);
  if (!s) {
    s = {
      clouds: new CloudField(WEATHERS[map.climate][weather], 1940),
      sun: sunDirection(map.season.day, map.season.hours[time], map.latitude),
    };
    known.set(key, s);
  }
  return s;
}
