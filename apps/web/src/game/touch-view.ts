import { AIRCRAFT, eraOf, MISSILES } from '@df3d/aircraft';
import { distance } from '@df3d/shared';
import { condition, hasTorpedo, mayJump, type PilotCommand, type Plane } from '@df3d/sim';
import { trueToIndicated } from '@df3d/world';
import type { PilotInput } from '../input/pilot.ts';
import type { Part } from '../input/touch.ts';
import { worn } from './match-view.ts';
import { quiet } from './mission-view.ts';
import type { Assist } from './assist.ts';
import type { Session } from './session.ts';

/** What the buttons under the fingers show. */
export interface TouchView {
  /** Buttons that make sense now; the others are hidden. */
  shown: ReadonlySet<Part>;
  /** Buttons whose effect lasts at the moment. */
  lit: ReadonlySet<Part>;
  /** Throttle lever, 0…1 and beyond where there is emergency power. */
  lever: number;
  emergency: boolean;
  /** Rounds left for every kind of gun. */
  rounds: string;
  dry: boolean;
  load: 'bomb' | 'torpedo' | 'missile';
  left: string;
  decoys: string;
  /** The lever for the wheels moves only the hook. */
  hook: boolean;
}

/** Lower (m) and slower (share of the speed never to be exceeded) than this one may want to land. */
const APPROACH = { height: 600, speed: 0.5 };
/** An aircraft in this condition may have to be left. */
const HOPELESS = 0.45;

/** Closer (m) to an enemy nobody hands the controls over. */
const HUNTED = 2500;
const hunted = (session: Session, { team, type, flight }: Plane): boolean =>
  session
    .views()
    .some(
      ({ plane: o }) =>
        o.team !== team &&
        o.status === 'flying' &&
        distance(o.flight.position, flight.position) < HUNTED * eraOf(type).reach,
    );

/** The buttons an aircraft needs at this moment, by its data. */
function buttons(
  session: Session,
  p: Plane,
  c: PilotCommand,
  before: ReadonlySet<Part>,
  assist: Assist,
): Set<Part> {
  const out = new Set<Part>(['pause']);
  if (session.online) out.add('scores');
  if (p.status !== 'flying') return out;
  for (const b of ['view', 'throttle', 'fire', 'zoom', 'track'] as const) out.add(b);
  const { flight: s, sensors } = p;
  const spec = AIRCRAFT[p.type];
  const speed = trueToIndicated(Math.hypot(s.velocity.x, s.velocity.y, s.velocity.z), s.position.y);
  if (p.bombs > 0 || sensors?.left.some((n) => n > 0)) out.add('drop');
  if (sensors && sensors.left.filter((n) => n > 0).length > 1) out.add('cycle');
  if (sensors && Math.max(sensors.flares, sensors.chaff) > 0) out.add('decoy');
  if (!sensors && spec.wing.flap.to > 0) {
    // A little faster than it appears it goes away again, so that it does not flicker.
    const most = (spec.limits.flapsTo ?? 90) * (before.has('flaps') ? 1.1 : 0.95);
    if (p.grounded || c.flaps || s.flaps > 0 || speed < most) out.add('flaps');
  }
  const { story, online } = session;
  if (story?.outcome === 'won' || (online?.mayGoHome && worn(p))) out.add('finish');
  const lands =
    s.touch.clearance < APPROACH.height && speed < spec.limits.neverExceed * APPROACH.speed;
  const calm = p.grounded ? c.throttle < 0.1 : lands || !hunted(session, p);
  if (assist.flies || (calm && assist.offers(session, p))) out.add('copilot');
  // The instructor brakes on the ground, and there the lever of the wheels is locked.
  if (p.grounded) return out;
  if (!spec.gear.fixed || spec.gear.hook) if (c.gear || s.gear > 0 || lands) out.add('gear');
  if (spec.airBrakes || spec.drag.brakes) out.add('brakes');
  const engines = s.health.engines.every((h) => h <= 0.05) || s.fuel <= 0;
  if (mayJump(p) && (engines || condition(p) < HOPELESS)) out.add('jump');
  if (!online && quiet(session, p)) out.add('fast');
  return out;
}

export function touchView(
  session: Session,
  p: Plane,
  input: PilotInput,
  before: ReadonlySet<Part>,
  assist: Assist,
): TouchView {
  const spec = AIRCRAFT[p.type];
  const { command, latched } = input;
  const lit = new Set<Part>(latched);
  if (command.gear) lit.add('gear');
  if (command.flaps) lit.add('flaps');
  if (input.diving) lit.add('brakes');
  if (input.forced) lit.add('throttle');
  if (assist.flies) lit.add('copilot');
  const kinds = [...new Set(spec.guns.map((g) => g.weapon))];
  const rounds = kinds.map((kind) =>
    spec.guns.reduce((sum, g, i) => sum + (g.weapon === kind ? p.rounds[i]! : 0), 0),
  );
  const { sensors } = p;
  const missile = sensors && spec.missiles?.[sensors.chosen]?.missile;
  return {
    shown: buttons(session, p, command, before, assist),
    lit,
    lever: input.lever,
    emergency: input.emergency,
    rounds: rounds.join(' · '),
    dry: rounds.every((n) => n < 60),
    load: missile ? 'missile' : hasTorpedo(p) ? 'torpedo' : 'bomb',
    left: missile
      ? `${MISSILES[missile].name} ${sensors.left[sensors.chosen]}`
      : p.bombs > 1
        ? String(p.bombs)
        : '',
    decoys: sensors ? String(Math.max(sensors.flares, sensors.chaff)) : '',
    hook: spec.gear.fixed === true,
  };
}
