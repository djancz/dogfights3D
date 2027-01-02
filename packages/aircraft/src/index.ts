import { a6m2 } from './a6m2.ts';
import { albatros5a } from './albatros5a.ts';
import { bf109e4 } from './bf109e4.ts';
import { bf109g6 } from './bf109g6.ts';
import { camel } from './camel.ts';
import { dfw5 } from './dfw5.ts';
import { dr1 } from './dr1.ts';
import { ERAS, type Era } from './eras.ts';
import { f15c } from './f15c.ts';
import { f16a } from './f16a.ts';
import { f86f } from './f86f.ts';
import { f35a } from './f35a.ts';
import { f4f4 } from './f4f4.ts';
import { f4u1 } from './f4u1.ts';
import { fokker7 } from './fokker7.ts';
import { fw190a8 } from './fw190a8.ts';
import { g4m1 } from './g4m1.ts';
import { he111h3 } from './he111h3.ts';
import { hurricane1 } from './hurricane1.ts';
import { jas39c } from './jas39c.ts';
import { ju87b2 } from './ju87b2.ts';
import { ki43 } from './ki43.ts';
import { me262 } from './me262.ts';
import { mig15bis } from './mig15bis.ts';
import { mig21bis } from './mig21bis.ts';
import { mig29 } from './mig29.ts';
import { mustang3 } from './mustang3.ts';
import { re8 } from './re8.ts';
import { se5a } from './se5a.ts';
import { sbd3 } from './sbd3.ts';
import { spad13 } from './spad13.ts';
import { spitfire1a } from './spitfire1a.ts';
import { su27 } from './su27.ts';
import { su57 } from './su57.ts';
import { d3a1 } from './d3a1.ts';
import { b5n2 } from './b5n2.ts';
import { b52g } from './b52g.ts';
import { tbf1 } from './tbf1.ts';
import { tu95m } from './tu95m.ts';
import type { AircraftId, AircraftSpec, Role, Side, Year } from './types.ts';

export * from './bombs.ts';
export * from './eras.ts';
export * from './missiles.ts';
export * from './nuclear.ts';
export * from './targets.ts';
export * from './types.ts';
export * from './units.ts';
export * from './weapons.ts';

export const AIRCRAFT: Record<AircraftId, AircraftSpec> = {
  spitfire1a,
  bf109e4,
  he111h3,
  mustang3,
  bf109g6,
  f4f4,
  a6m2,
  camel,
  se5a,
  // The first of a side and a year is the one most of its pilots flew.
  albatros5a,
  dr1,
  re8,
  dfw5,
  sbd3,
  g4m1,
  f16a,
  mig29,
  su27,
  f35a,
  d3a1,
  b5n2,
  tbf1,
  spad13,
  fokker7,
  hurricane1,
  ju87b2,
  f4u1,
  ki43,
  fw190a8,
  me262,
  f15c,
  mig21bis,
  jas39c,
  su57,
  f86f,
  mig15bis,
  b52g,
  tu95m,
};
export const AIRCRAFT_IDS = Object.keys(AIRCRAFT) as AircraftId[];
export const FIGHTER_IDS = AIRCRAFT_IDS.filter((id) => AIRCRAFT[id].role === 'fighter');
/** Aircraft a player can fly. */
export const PLAYER_IDS = AIRCRAFT_IDS.filter(
  (id) => AIRCRAFT[id].role !== 'bomber' || AIRCRAFT[id].piloted,
);
export const flewIn = (spec: AircraftSpec, year: Year): boolean =>
  spec.year === year || (spec.also?.includes(year) ?? false);
/** The fighters one side flew in a year, the usual one first. */
export const fightersOf = (side: Side, year: Year): AircraftId[] =>
  FIGHTER_IDS.filter((id) => AIRCRAFT[id].side === side && flewIn(AIRCRAFT[id], year));
/** The n-th of them, so that a formation can mix its types. */
export const fighterOf = (side: Side, year: Year, n = 0): AircraftId => {
  const all = fightersOf(side, year);
  return all[n % all.length]!;
};
/** What one side flew in a year for a role; null = nothing in the game. */
export const typeOf = (role: Role, side: Side, year: Year): AircraftId | null =>
  AIRCRAFT_IDS.find((id) => {
    const a = AIRCRAFT[id];
    return a.role === role && a.side === side && a.year === year;
  }) ?? null;
/** Some engines had no rating for emergencies: theirs repeats the one for combat. */
export const hasEmergency = ({ engine: e }: AircraftSpec): boolean =>
  e.kind === 'jet'
    ? e.wet !== undefined
    : e.emergency.power.some(
        ([h, kw], i) => kw !== e.combat.power[i]?.[1] || h !== e.combat.power[i]?.[0],
      );
/** Engines that the air cools have no coolant to watch or to lose. */
export const hasCoolant = ({ engine: e }: AircraftSpec): boolean =>
  e.kind !== 'jet' && e.cooling !== 'air' && e.layout !== 'radial' && e.layout !== 'rotary';
/** Its oil, not a coolant, runs out after a hit, and its gauge shows the heat of the cylinders. */
export const isRadial = ({ engine: e }: AircraftSpec): boolean =>
  e.kind !== 'jet' && e.layout === 'radial';
export const eraOf = (id: AircraftId): Era => ERAS[AIRCRAFT[id].year];
