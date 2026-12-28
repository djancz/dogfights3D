import { MAP_IDS, type MapId } from '@df3d/world';
import { MAP_FILES } from './battlefield.ts';

/** Size of the files (MB), for whoever pays for the connection. */
export const SIZES: Readonly<Record<MapId, number>> = {
  dover: 0.8,
  guadalcanal: 1.2,
  somme: 1.7,
  harz: 2.6,
  stewart: 0,
  yalu: 2.5,
  novaya: 1.4,
};
export const megabytes = (ids: readonly MapId[]): number =>
  Math.ceil(ids.reduce((sum, id) => sum + SIZES[id], 0));

/** Maps that are not on the device yet; null = this browser keeps nothing. */
export async function missingMaps(): Promise<MapId[] | null> {
  if (!('caches' in window)) return null;
  const here = await Promise.all(
    MAP_IDS.map((id) => caches.match(MAP_FILES[id], { ignoreVary: true })),
  );
  return MAP_IDS.filter((_, i) => !here[i]);
}

/** Fetches maps one after the other; the worker keeps whatever passes it. */
export async function keepMaps(ids: readonly MapId[], done: (id: MapId) => void): Promise<void> {
  for (const id of ids) {
    const answer = await fetch(MAP_FILES[id]);
    if (!answer.ok) throw new Error(`map: HTTP ${answer.status}`);
    await answer.arrayBuffer();
    done(id);
  }
}
