import type { Land, MapId } from '@df3d/world';
import { useEffect, useState } from 'react';
import { landOf, loadLand } from '../game/battlefield.ts';

/** The land of a map; null while it is on its way. */
export function useLand(id: MapId): Land | null {
  const [land, setLand] = useState<Land | null>(null);
  useEffect(() => {
    let wanted = true;
    // Without a map there is only no picture; the flight itself says what is wrong.
    loadLand(id).then(
      (l) => wanted && setLand(l),
      () => undefined,
    );
    return () => void (wanted = false);
  }, [id]);
  return landOf(id) ?? (land?.map === id ? land : null);
}
