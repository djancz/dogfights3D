import { eraOf, type Side } from '@df3d/aircraft';
import { THEATRES } from '@df3d/campaign';
import { clamp, distance, vec, type Vec3 } from '@df3d/shared';
import { parkingPlace, type Plane, type World } from '@df3d/sim';
import { fromField, type Field, type Ground } from '@df3d/world';

/** Where a battle takes place: half way between the nearest airfields of both sides. */
export interface Arena {
  x: number;
  z: number;
  /** Direction from the allies to the axis, seen from above. */
  way: { x: number; z: number };
  /** Null when a side has no airfield on this map. */
  home: Readonly<Record<Side, Field | null>>;
}

export function arenaOf(ground: Ground): Arena {
  let best: Arena | null = null;
  let least = Infinity;
  for (const a of ground.fields)
    for (const b of ground.fields) {
      const away = Math.hypot(b.x - a.x, b.z - a.z);
      if (a.side !== 'allies' || b.side !== 'axis' || away >= least) continue;
      least = away;
      best = {
        x: (a.x + b.x) / 2,
        z: (a.z + b.z) / 2,
        way: { x: (b.x - a.x) / away, z: (b.z - a.z) / away },
        home: { allies: a, axis: b },
      };
    }
  return best ?? farFrom(ground);
}

/** Only one side has airfields here: the battle is over the usual place, the other one flies in. */
function farFrom(ground: Ground): Arena {
  const { map, homeward, fields } = ground;
  const guest = homeward?.axis === undefined ? 'allies' : 'axis';
  const heading = homeward?.[guest];
  if (heading === undefined || !map) throw new Error('a battle needs a way in for each side');
  const { x, z } = THEATRES[map].centre;
  const away = (f: Field): number => Math.hypot(f.x - x, f.z - z);
  const home = [...fields].sort((a, b) => away(a) - away(b))[0] ?? null;
  // Guests go home to where they came from.
  const s = guest === 'axis' ? 1 : -1;
  return {
    x,
    z,
    way: { x: s * Math.sin(heading), z: -s * Math.cos(heading) },
    home: guest === 'axis' ? { allies: home, axis: null } : { allies: null, axis: home },
  };
}

/** The same between the same airfields, but around another place. */
export const arenaAt = (ground: Ground, { x, z }: { x: number; z: number }): Arena => ({
  ...arenaOf(ground),
  x,
  z,
});

/** Nobody starts closer than this to the edge of the map (m). */
const MARGIN = 2500;

export const onMap = (g: Ground, v: Vec3): Vec3 =>
  vec(
    clamp(v.x, MARGIN - g.halfWidth, g.halfWidth - MARGIN),
    v.y,
    clamp(v.z, MARGIN - g.halfDepth, g.halfDepth - MARGIN),
  );

export interface Place {
  position: Vec3;
  heading: number;
}

/** `ahead` metres from the middle towards the axis, `aside` to the right of that way. */
export function inArena(a: Arena, ahead: number, aside: number, height: number): Vec3 {
  const { x, z } = a.way;
  return vec(a.x + x * ahead - z * aside, height, a.z + z * ahead + x * aside);
}

/** Heading from a place to the middle of the battle. */
export const towardsMiddle = (a: Arena, from: Vec3): number =>
  Math.atan2(a.x - from.x, -(a.z - from.z));

/** Room (m) somebody who comes back needs: from enemies, and from friends who do the same. */
const FROM_ENEMIES = 4500;
const FROM_FRIENDS = 260;

/**
 * The first of some places that is far from every enemy. When there is none, the one where the
 * nearest enemy is farthest.
 */
export function quietest(
  places: readonly Vec3[],
  world: World,
  team: number,
  /** Size of the battle against one of 1940. */
  reach = 1,
): Vec3 {
  let best = places[0]!;
  let most = -Infinity;
  for (const at of places) {
    let enemy = Infinity;
    let friend = Infinity;
    for (const p of world.planes) {
      if (p.status !== 'flying') continue;
      const away = distance(at, p.flight.position);
      if (p.team === team) friend = Math.min(friend, away);
      else enemy = Math.min(enemy, away);
    }
    if (friend < FROM_FRIENDS) continue;
    if (enemy >= FROM_ENEMIES * reach) return at;
    if (enemy > most) {
      most = enemy;
      best = at;
    }
  }
  return best;
}

/** A free place to start from at the end of a strip; null when all are taken. */
export function freeSlot(f: Field, world: World): number | null {
  for (let slot = 0; slot < 9; slot++) {
    const { along, across } = parkingPlace(f, slot);
    const { x, z } = fromField(f, along, across);
    const taken = world.planes.some(
      ({ status, flight: { position: q } }) =>
        status !== 'gone' && Math.hypot(q.x - x, q.z - z) < (f.deck ? 7 : 30) && q.y < f.y + 60,
    );
    if (!taken) return slot;
  }
  return null;
}

/** Whoever flies home is out of the battle this far (m) from the middle, and from every enemy. */
const OUT = 7000;
const UNSEEN = 4500;

/** An aircraft is so far away that its flight can end without a loss. */
export function outOfBattle(p: Plane, planes: readonly Plane[], a: Arena): boolean {
  const at = p.flight.position;
  const { reach } = eraOf(p.type);
  return (
    p.status === 'flying' &&
    Math.hypot(at.x - a.x, at.z - a.z) > OUT * reach &&
    planes.every(
      (o) =>
        o.team === p.team ||
        o.status !== 'flying' ||
        distance(o.flight.position, at) > UNSEEN * reach,
    )
  );
}
