import {
  AIRCRAFT,
  AIRCRAFT_IDS,
  fighterOf,
  TARGETS,
  type AircraftId,
  type Side,
} from '@df3d/aircraft';
import { CARRIER, carrierGroup, FLEET } from '@df3d/campaign';
import { clamp, createRng, vec, type Vec3 } from '@df3d/shared';
import { besideLeader, SKILLS, type Entry } from '@df3d/sim';
import { indicatedToTrue } from '@df3d/world';
import type { QuickBattle } from './quick-battle.ts';

/** Metres from the own carrier to those who come for it, and from the target to where a strike begins. */
const COMING = { air: 8500, deck: 11_500 };
const STRIKE = 7500;
const GUARD = 1500;

/** Name of the strip on the ship of a side. */
export const deckName = (side: Side): string => TARGETS[CARRIER[side]].name;

/** Aircraft of a side that attack ships for a living, in the year of the carriers. */
export const strikersOf = (side: Side): AircraftId[] =>
  AIRCRAFT_IDS.filter((id) => {
    const a = AIRCRAFT[id];
    return a.side === side && a.year === 1942 && a.role !== 'fighter' && a.gear.hook === true;
  });

/** Puts everybody around the two carriers: some guard, some attack, and the player begins on deck or in the air. */
export function carrierEntries(b: QuickBattle, seed: number): Entry[] {
  const rng = createRng(seed);
  const { side: own, role } = AIRCRAFT[b.aircraft];
  const other: Side = own === 'allies' ? 'axis' : 'allies';
  const home = FLEET[own];
  const goal = FLEET[other];
  const far = Math.hypot(goal.x - home.x, goal.z - home.z);
  const way = { x: (goal.x - home.x) / far, z: (goal.z - home.z) / far };
  const out = Math.atan2(way.x, -way.z);
  /** So many metres from the own ship towards the other one, and to the right of that way. */
  const at = (ahead: number, aside: number, height: number): Vec3 =>
    vec(home.x + way.x * ahead - way.z * aside, height, home.z + way.z * ahead + way.x * aside);
  const deck = b.start === 'deck';
  const attacks = role !== 'fighter';
  const above = b.start === 'advantage' ? 700 : b.start === 'bounced' ? -500 : 0;
  const entries: Entry[] = [];

  const group = (
    side: Side,
    type: AircraftId,
    count: number,
    from: Vec3,
    heading: number,
    skill: number,
    route: readonly Vec3[],
    over: Partial<Entry> = {},
  ): void => {
    const first = entries.length;
    const bomber = AIRCRAFT[type].role !== 'fighter';
    for (let i = 0; i < count; i++)
      entries.push({
        side,
        type,
        pilot: 'bot',
        position: besideLeader(from, heading, i, bomber),
        heading,
        speed: indicatedToTrue(bomber ? 85 : 100, from.y),
        skill: clamp(skill + rng.range(-0.08, 0.08), 0.05, 1),
        route,
        ...(i > 0 ? { leader: first } : {}),
        ...over,
      });
  };

  // The own flight: the player first, then his friends; a striker has fighters for company.
  const begin = attacks ? far - STRIKE : 1200;
  const patrol = attacks
    ? [at(far - 1500, 1500, b.altitude + 400), at(far - 1500, -1500, b.altitude + 400)]
    : [at(3000, 1500, b.altitude), at(3000, -1500, b.altitude)];
  const own0 = at(begin, 0, b.altitude + (attacks ? 0 : above));
  group(own, b.aircraft, 1, own0, out, 0.45, patrol, {
    pilot: 'player',
    ...(attacks || b.bombs ? { bombs: true } : {}),
    ...(deck ? { parked: { field: deckName(own), slot: 0 } } : {}),
  });
  const friend = attacks ? fighterOf(own, 1942) : b.aircraft;
  for (let i = 0; i < b.friends; i++) {
    const beside = at(
      begin - 60 * (i + 1),
      (i % 2 ? 90 : -90) * (1 + (i >> 1)),
      own0.y + (attacks ? 350 : 0),
    );
    group(own, friend, 1, beside, out, 0.45, patrol, {
      // Fighters stay with the fighter they follow; an escort finds its own way.
      ...(attacks ? {} : { leader: 0 }),
      ...(deck ? { parked: { field: deckName(own), slot: i + 1 } } : {}),
    });
  }

  // Enemy fighters guard their ship against a strike, and come along with their own.
  const coming = deck ? COMING.deck : COMING.air;
  const skill = SKILLS[b.level];
  const back = out + Math.PI;
  const bounced = b.start === 'bounced' && !attacks;
  if (b.fighters > 0)
    group(
      other,
      fighterOf(other, 1942, seed),
      b.fighters,
      attacks
        ? at(far - GUARD, rng.range(-900, 900), b.altitude + 300)
        : at(
            bounced ? -4500 : coming,
            rng.range(-900, 900),
            b.altitude + (b.bombers > 0 ? 450 : 0),
          ),
      bounced ? out : back,
      skill,
      attacks
        ? [at(far - 800, 2200, b.altitude + 300), at(far - 800, -2200, b.altitude + 300)]
        : [at(0, 1800, b.altitude), at(0, -1800, b.altitude)],
    );
  const types = strikersOf(other);
  for (let i = 0; i < b.bombers && types.length > 0; i++) {
    const type = types[i % types.length]!;
    group(
      other,
      type,
      1,
      at(coming - 500 + 120 * i, (i % 2 ? 140 : -140) * (i + 1), 3000),
      back,
      skill,
      [at(0, 0, 3000)],
      {
        bombs: true,
        orders: {
          group: carrierGroup(own),
          how: AIRCRAFT[type].role === 'torpedoBomber' ? 'torpedo' : 'dive',
          runs: 0,
          thenHome: true,
        },
      },
    );
  }
  return entries;
}
