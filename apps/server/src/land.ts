import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { DOVER, readMap, type Land } from '@df3d/world';

/** The battlefield, read from the package of the maps. */
export const loadLand = async (): Promise<Land> =>
  readMap(DOVER, await readFile(fileURLToPath(import.meta.resolve('@df3d/world/maps/dover.bin'))));
