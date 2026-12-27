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
/** The clouds take a tenth of a second to work out, and many maps and hours share them. */
const fields = new Map<string, CloudField>();

function cloudsOf(climate: MapSpec['climate'], weather: WeatherId): CloudField {
  const key = `${climate} ${weather}`;
  let field = fields.get(key);
  if (!field) fields.set(key, (field = new CloudField(WEATHERS[climate][weather], 1940)));
  return field;
}

/** Sky over a map; the same choice gives the same clouds everywhere, so it is worked out once. */
export function skyOver(map: MapSpec, { weather, time }: Conditions): Sky {
  const key = `${map.id} ${weather} ${time}`;
  let s = known.get(key);
  if (!s) {
    s = {
      clouds: cloudsOf(map.climate, weather),
      sun: sunDirection(map.season.day, map.season.hours[time], map.latitude),
    };
    known.set(key, s);
  }
  return s;
}
