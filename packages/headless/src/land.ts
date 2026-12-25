import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { MAPS, readMap, type Land, type MapId } from '@df3d/world';

const FOLDER = join(import.meta.dirname, '../../world/maps');

/** A real battlefield for tests and tools. */
export const loadLand = (id: MapId): Promise<Land> =>
  readMap(MAPS[id], readFileSync(join(FOLDER, `${id}.bin`)));
