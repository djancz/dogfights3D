import {
  AIRCRAFT,
  eraOf,
  fighterOf,
  flewIn,
  type AircraftId,
  type Side,
  type Year,
} from '@df3d/aircraft';
import { createRng, vec } from '@df3d/shared';
import { besideLeader, SKILLS, type Entry } from '@df3d/sim';
import { indicatedToTrue, type DayTime, type Ground, type WeatherId } from '@df3d/world';

/** Choices for a battle flown right away. */
export interface QuickBattle {
  /** Some aircraft flew for many years; without it the battle is of the year of the own one. */
  year?: Year;
  aircraft: AircraftId;
  /** Other aircraft on the own side, and fighters and bombers against it. */
  friends: number;
  fighters: number;
  bombers: number;
  /** 0…3: beginners, regulars, veterans, aces. */
  level: 0 | 1 | 2 | 3;
  /** One of the heights of its era. */
  altitude: number;
  start: 'even' | 'advantage' | 'bounced';
  weather: WeatherId;
  time: DayTime;
  /** Takes off with bombs, when the type can carry any. */
  bombs: boolean;
  /** Anti-aircraft guns on land and on the ships. */
  guns: boolean;
}

export const DEFAULT_BATTLE: QuickBattle = {
  aircraft: 'spitfire1a',
  friends: 1,
  fighters: 2,
  bombers: 0,
  level: 0,
  altitude: 3000,
  start: 'even',
  weather: 'scattered',
  time: 'morning',
  bombs: false,
  guns: true,
};

/** The year of a battle: the chosen one, if the own aircraft flew then. */
export function yearOf({ year, aircraft }: Pick<QuickBattle, 'year' | 'aircraft'>): Year {
  const spec = AIRCRAFT[aircraft];
  return year !== undefined && flewIn(spec, year) ? year : spec.year;
}

/** Places both sides around a point of the map. */
export function battleEntries(
  b: QuickBattle,
  ground: Ground,
  seed: number,
  centre: { x: number; z: number } = { x: 0, z: 0 },
): Entry[] {
  const rng = createRng(seed);
  const { side: own } = AIRCRAFT[b.aircraft];
  const year = yearOf(b);
  const other: Side = own === 'allies' ? 'axis' : 'allies';
  const skill = SKILLS[b.level];
  const floor = ground.height(centre.x, centre.z) + b.altitude;
  const { pace, reach } = eraOf(b.aircraft);
  const cruise = (altitude: number): number => indicatedToTrue(100 * pace, altitude);
  const entries: Entry[] = [];

  const above = (b.start === 'advantage' ? 700 : b.start === 'bounced' ? -500 : 0) * reach;
  const group = (
    side: Side,
    type: AircraftId,
    count: number,
    x: number,
    y: number,
    z: number,
    heading: number,
    level: number,
    speed: number,
    route: Entry['route'],
    playerFirst = false,
  ): void => {
    const first = entries.length;
    const bomber = AIRCRAFT[type].role === 'bomber';
    const at = vec(centre.x + x, y, centre.z + z);
    for (let i = 0; i < count; i++)
      entries.push({
        side,
        type,
        pilot: playerFirst && i === 0 ? 'player' : 'bot',
        position: besideLeader(at, heading, i, bomber),
        heading,
        speed,
        skill: Math.min(1, Math.max(0.05, level + rng.range(-0.08, 0.08))),
        ...(route ? { route: route.map((p) => vec(p.x + centre.x, p.y, p.z + centre.z)) } : {}),
        ...(i > 0 ? { leader: first } : {}),
        // Bombers come for the convoy off Dover.
        ...(bomber ? { bombs: true, orders: { group: 'convoy', how: 'level' } } : {}),
        ...(playerFirst && i === 0 && b.bombs ? { bombs: true } : {}),
      });
  };

  const here = floor + above;
  const bounced = b.start === 'bounced';
  group(
    own,
    b.aircraft,
    b.friends + 1,
    0,
    here,
    3400 * reach,
    0,
    0.45,
    cruise(here),
    [vec(0, floor, -3000 * reach), vec(0, floor, 3000 * reach)],
    true,
  );
  if (b.fighters > 0)
    group(
      other,
      // Where a side flew several types, every battle meets another one.
      fighterOf(other, year, seed),
      b.fighters,
      rng.range(-900, 900) * reach,
      floor + (b.bombers > 0 ? 450 : 0),
      (bounced ? 5600 : -3400) * reach,
      bounced ? 0 : Math.PI,
      skill,
      cruise(floor),
      [vec(0, floor, 3000 * reach), vec(0, floor, -3000 * reach)],
    );
  if (b.bombers > 0)
    group(
      other,
      'he111h3',
      b.bombers,
      rng.range(-700, 700),
      floor,
      -2600,
      Math.PI,
      skill,
      indicatedToTrue(82, floor),
      [vec(0, floor, 14_000), vec(6000, floor, 24_000)],
    );
  return entries;
}
