import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { MAP_IDS, MAPS, readMap, type Ground, type Land, type MapId } from '@df3d/world';

/** The battlefields by their maps. */
export type Lands = Readonly<Record<MapId, Ground>>;

const load = async (id: MapId): Promise<Land> =>
  readMap(
    MAPS[id],
    await readFile(fileURLToPath(import.meta.resolve(`@df3d/world/maps/${id}.bin`))),
  );

/** All battlefields, read from the package of the maps. */
export async function loadLands(): Promise<Lands> {
  const all = await Promise.all(MAP_IDS.map(async (id) => [id, await load(id)] as const));
  return Object.fromEntries(all) as Record<MapId, Land>;
}
