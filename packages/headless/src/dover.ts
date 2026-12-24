import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DOVER, readMap, type Land } from '@df3d/world';

/** The real battlefield for tests and tools. */
export const loadDover = (): Promise<Land> =>
  readMap(DOVER, readFileSync(join(import.meta.dirname, '../../world/maps/dover.bin')));
