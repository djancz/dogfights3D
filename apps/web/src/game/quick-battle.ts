import { AIRCRAFT, fighterOf, type AircraftId, type Side } from '@df3d/aircraft';
import { createRng, vec } from '@df3d/shared';
import { formationPlace, type Entry } from '@df3d/sim';
import { indicatedToTrue, type DayTime, type Ground, type WeatherId } from '@df3d/world';

/** Choices for a battle flown right away. */
export interface QuickBattle {
  aircraft: AircraftId;
  /** Other aircraft on the own side, and fighters and bombers against it. */
  friends: number;
  fighters: number;
  bombers: number;
  /** 0…3: beginners, regulars, veterans, aces. */
  level: 0 | 1 | 2 | 3;
  altitude: 1000 | 3000 | 6000;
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

export const SKILLS = [0.15, 0.45, 0.72, 0.95] as const;

/** Places both sides around a point of the map. */
export function battleEntries(
  b: QuickBattle,
  ground: Ground,
  seed: number,
  centre: { x: number; z: number } = { x: 0, z: 0 },
): Entry[] {
  const rng = createRng(seed);
  const { side: own, year } = AIRCRAFT[b.aircraft];
  const other: Side = own === 'allies' ? 'axis' : 'allies';
  const skill = SKILLS[b.level];
  const floor = ground.height(centre.x, centre.z) + b.altitude;
  const cruise = (altitude: number): number => indicatedToTrue(100, altitude);
  const entries: Entry[] = [];

  const above = b.start === 'advantage' ? 700 : b.start === 'bounced' ? -500 : 0;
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
    const sin = Math.sin(heading);
    const cos = Math.cos(heading);
    for (let i = 0; i < count; i++) {
      const at = formationPlace(i, bomber);
      entries.push({
        side,
        type,
        pilot: playerFirst && i === 0 ? 'player' : 'bot',
        position: vec(
          centre.x + x + at.x * cos - at.z * sin,
          y + at.y,
          centre.z + z + at.x * sin + at.z * cos,
        ),
        heading,
        speed,
        skill: Math.min(1, Math.max(0.05, level + rng.range(-0.08, 0.08))),
        ...(route ? { route: route.map((p) => vec(p.x + centre.x, p.y, p.z + centre.z)) } : {}),
        ...(i > 0 ? { leader: first } : {}),
        // Bombers come for the convoy off Dover.
        ...(bomber ? { bombs: true, orders: { group: 'convoy', how: 'level' } } : {}),
        ...(playerFirst && i === 0 && b.bombs ? { bombs: true } : {}),
      });
    }
  };

  const here = floor + above;
  const bounced = b.start === 'bounced';
  group(
    own,
    b.aircraft,
    b.friends + 1,
    0,
    here,
    3400,
    0,
    0.45,
    cruise(here),
    [vec(0, floor, -3000), vec(0, floor, 3000)],
    true,
  );
  if (b.fighters > 0)
    group(
      other,
      fighterOf(other, year),
      b.fighters,
      rng.range(-900, 900),
      floor + (b.bombers > 0 ? 450 : 0),
      bounced ? 5600 : -3400,
      bounced ? 0 : Math.PI,
      skill,
      cruise(floor),
      [vec(0, floor, 3000), vec(0, floor, -3000)],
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
