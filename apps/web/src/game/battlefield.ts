import type { WorldSetup } from '@df3d/sim';
import {
  MAPS,
  readMap,
  skyOver,
  type Conditions,
  type Land,
  type MapId,
  type MapSpec,
} from '@df3d/world';
import doverFile from '@df3d/world/maps/dover.bin?url';
import guadalcanalFile from '@df3d/world/maps/guadalcanal.bin?url';
import harzFile from '@df3d/world/maps/harz.bin?url';
import novayaFile from '@df3d/world/maps/novaya.bin?url';
import sommeFile from '@df3d/world/maps/somme.bin?url';
import stewartFile from '@df3d/world/maps/stewart.bin?url';
import yaluFile from '@df3d/world/maps/yalu.bin?url';
import type { Scenery } from '../scene/stage.ts';

export const MAP_FILES: Record<MapId, string> = {
  dover: doverFile,
  guadalcanal: guadalcanalFile,
  somme: sommeFile,
  harz: harzFile,
  stewart: stewartFile,
  yalu: yaluFile,
  novaya: novayaFile,
};

const lands = new Map<MapId, Land>();
const coming = new Map<MapId, Promise<Land>>();

/** A map that is there already. */
export const landOf = (id: MapId): Land | undefined => lands.get(id);

/** Loads a map when it is needed for the first time; later battles use it again. */
export function loadLand(id: MapId): Promise<Land> {
  let land = coming.get(id);
  if (!land) {
    land = fetch(MAP_FILES[id])
      .then(async (r) => {
        if (!r.ok) throw new Error(`map: HTTP ${r.status}`);
        const l = await readMap(MAPS[id], new Uint8Array(await r.arrayBuffer()));
        lands.set(id, l);
        return l;
      })
      .catch((e: unknown) => {
        coming.delete(id);
        throw e;
      });
    coming.set(id, land);
  }
  return land;
}

const known = new Map<string, Scenery>();

/** Sky over the map; the same object for the same choice, so that the picture is not rebuilt. */
export function scenery(land: Land, c: Conditions): Scenery {
  const map: MapSpec = land.spec;
  const key = `${map.id} ${c.weather} ${c.time}`;
  let s = known.get(key);
  if (!s) known.set(key, (s = { land, ...skyOver(map, c) }));
  return s;
}

/** What the bots see: the same sun and the same clouds. */
export const sightIn = (s: Scenery): NonNullable<WorldSetup['sight']> => ({
  sun: s.sun,
  clear: (a, b) => s.clouds.clear(a, b),
});
