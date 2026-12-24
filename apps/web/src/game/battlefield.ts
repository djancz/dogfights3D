import type { WorldSetup } from '@df3d/sim';
import {
  AUGUST_15,
  CloudField,
  DAY_TIMES,
  DOVER,
  readMap,
  sunDirection,
  WEATHERS,
  type DayTime,
  type Land,
  type WeatherId,
} from '@df3d/world';
import doverFile from '@df3d/world/maps/dover.bin?url';
import type { Scenery } from '../scene/stage.ts';

let dover: Promise<Land> | null = null;

/** Loads the map once; later battles use it again. */
export function loadDover(): Promise<Land> {
  dover ??= fetch(doverFile)
    .then(async (r) => {
      if (!r.ok) throw new Error(`map: HTTP ${r.status}`);
      return readMap(DOVER, new Uint8Array(await r.arrayBuffer()));
    })
    .catch((e: unknown) => {
      dover = null;
      throw e;
    });
  return dover;
}

export interface Conditions {
  weather: WeatherId;
  time: DayTime;
}

const known = new Map<string, Scenery>();

/** Sky over the map; the same choice gives the same clouds, so it is kept. */
export function scenery(land: Land, c: Conditions): Scenery {
  const key = `${c.weather} ${c.time}`;
  let s = known.get(key);
  if (!s) {
    s = {
      land,
      clouds: new CloudField(WEATHERS[c.weather], 1940),
      sun: sunDirection(AUGUST_15, DAY_TIMES[c.time], DOVER.latitude),
    };
    known.set(key, s);
  }
  return s;
}

/** What the bots see: the same sun and the same clouds. */
export const sightIn = (s: Scenery): NonNullable<WorldSetup['sight']> => ({
  sun: s.sun,
  clear: (a, b) => s.clouds.clear(a, b),
});
