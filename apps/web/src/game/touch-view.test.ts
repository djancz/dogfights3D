import { AIRCRAFT, type AircraftId } from '@df3d/aircraft';
import { quat, vec } from '@df3d/shared';
import { createFlight, idleCommand, noDamage, sensorsFor, type Plane } from '@df3d/sim';
import { expect, it } from 'vitest';
import type { PilotInput } from '../input/pilot.ts';
import type { Assist } from './assist.ts';
import type { Part } from '../input/touch.ts';
import type { Session } from './session.ts';
import { touchView } from './touch-view.ts';

interface Flown {
  /** Metres per second and metres above the ground. */
  speed?: number;
  height?: number;
  grounded?: boolean;
  plane?: Partial<Plane>;
  session?: object;
  before?: Part[];
  /** What the copilot could do, and does. */
  offers?: 'home' | 'leave';
  flies?: 'home' | 'leave';
}

function view(type: AircraftId, o: Flown = {}) {
  const spec = AIRCRAFT[type];
  const height = o.height ?? 2000;
  const flight = createFlight(type, vec(0, height, 0), vec(0, 0, -(o.speed ?? 150)), quat(), 300);
  flight.touch.clearance = o.grounded ? 1 : height;
  const plane = {
    ...{ id: 1, team: 1, type, flight, status: 'flying', grounded: o.grounded ?? false },
    ...{
      damage: noDamage(spec.engine.mounts.length),
      rounds: spec.guns.map((g) => g.rounds),
      bombs: 0,
      load: 0,
    },
    ...{ sensors: sensorsFor(spec), command: idleCommand() },
    ...o.plane,
  } as unknown as Plane;
  const session = { online: null, story: null, things: [], views: () => [], ...o.session };
  const input = {
    ...{
      command: { ...idleCommand(), throttle: o.grounded ? 0 : 1 },
      latched: new Set(),
      lever: 1,
      forced: false,
      diving: false,
    },
    emergency: true,
  };
  const assist = { offers: () => o.offers ?? null, flies: o.flies ?? null } as unknown as Assist;
  return touchView(
    ...[session as unknown as Session, plane, input as unknown as PilotInput],
    ...[new Set(o.before), assist],
  );
}
const extra = (type: AircraftId, o?: Flown): Part[] => {
  const always = ['pause', 'view', 'throttle', 'fire', 'zoom', 'track'];
  return [...view(type, o).shown].filter((p) => !always.includes(p)).sort();
};

it('shows a fighter in the middle of the sky hardly any buttons', () => {
  expect(extra('spitfire1a', { session: { views: () => [enemy(900)] } })).toEqual([]);
  // Far from everybody time may run faster, but not in a battle with others.
  expect(extra('spitfire1a')).toEqual(['fast']);
  expect(extra('spitfire1a', { session: { online: { mayGoHome: false } } })).toEqual(['scores']);
});

it('offers wheels and flaps to whoever is slow and low, by the data of the aircraft', () => {
  const landing: Flown = { speed: 60, height: 200 };
  const near = { ...landing, session: { views: () => [enemy(900)] } };
  expect(extra('spitfire1a', near)).toEqual(['flaps', 'gear']);
  // Wheels of 1918 never move, and there are no flaps.
  expect(extra('camel', near)).toEqual([]);
  // Fixed wheels as well, but a hook and dive brakes.
  expect(extra('d3a1', near)).toEqual(['brakes', 'flaps', 'gear']);
  expect(view('d3a1', near).hook).toBe(true);
  expect(view('spitfire1a', near).hook).toBe(false);
  expect(extra('spitfire1a', { ...near, grounded: true })).toEqual(['flaps']);
});

it('does not let the flaps flicker around their greatest speed', () => {
  const most = AIRCRAFT.spitfire1a.limits.flapsTo ?? 90;
  const at = (before: Part[]) => extra('spitfire1a', { height: 20, speed: most * 1.02, before });
  expect(at([])).not.toContain('flaps');
  expect(at(['flaps'])).toContain('flaps');
});

it('lets the aircraft land and take off by itself, but not with an enemy near', () => {
  const home: Flown = { offers: 'home' };
  expect(extra('spitfire1a', home)).toContain('copilot');
  expect(extra('spitfire1a')).not.toContain('copilot');
  const near = { session: { views: () => [enemy(900)] } };
  expect(extra('spitfire1a', { ...home, ...near })).not.toContain('copilot');
  // Whoever flies low and slow is about to land anyway.
  expect(extra('spitfire1a', { ...home, ...near, speed: 60, height: 200 })).toContain('copilot');
  expect(extra('spitfire1a', { offers: 'leave', grounded: true })).toContain('copilot');
  const v = view('spitfire1a', { flies: 'home', ...near });
  expect(v.shown).toContain('copilot');
  expect(v.lit).toContain('copilot');
});

it('gives a jet its missiles, decoys and brakes, and tells how many are left', () => {
  const v = view('f16a');
  for (const b of ['drop', 'decoy', 'brakes'] as const) expect(v.shown).toContain(b);
  expect(v.shown).not.toContain('flaps');
  expect(v.load).toBe('missile');
  expect(v.left).toMatch(/^AIM-\S+ \d$/);
});

it('shows bombs while there are any, and the parachute when it is time', () => {
  expect(view('mustang3', { plane: { bombs: 2 } })).toMatchObject({ load: 'bomb', left: '2' });
  expect(extra('mustang3', { plane: { bombs: 0 } })).not.toContain('drop');
  const damage = { ...noDamage(1), fire: 0.8 };
  expect(extra('spitfire1a', { plane: { damage } })).toContain('jump');
  // The Royal Air Force of 1918 gave its pilots none.
  const burning = { ...noDamage(1), fire: 0.8 };
  expect(extra('camel', { plane: { damage: burning } })).not.toContain('jump');
});

it('ends a mission that is won, and only lets watch what is lost', () => {
  const session = { story: { outcome: 'won' } };
  expect(extra('spitfire1a', { session })).toContain('finish');
  expect([...view('spitfire1a', { plane: { status: 'falling' } }).shown]).toEqual(['pause']);
});

/** Somebody to be afraid of, so many metres ahead. */
function enemy(away: number) {
  const flight = { position: vec(0, 2000, -away) };
  return { plane: { id: 2, team: 2, type: 'bf109e4', status: 'flying', flight } };
}
