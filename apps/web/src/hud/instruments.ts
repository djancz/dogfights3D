import { AIRCRAFT, BOMBS, hasCoolant, hasEmergency, TARGETS, WEAPONS } from '@df3d/aircraft';
import { hasTorpedo, LOCKED, serviceDone } from '@df3d/sim';
import { trueToIndicated } from '@df3d/world';
import { fx, t } from '../i18n.ts';
import { airCooled, engineCelsius, powerText } from '../readings.ts';
import type { HudFrame } from './hud.ts';
import { jetWarnings, machOf, throttleText, weaponRows } from './jet.ts';
import { wrap, type Pen } from './mission.ts';
import { CLUSTER, CORNER, letters } from './room.ts';
import { escape } from './warning.ts';

const INK = '#f4f0e2';
const WARN = '#ffb03a';
const DANGER = '#ff5a3c';

type Row = [name: string, value: string, colour: string];

const indicatedSpeed = ({ velocity: v, position }: HudFrame['flight']): number =>
  trueToIndicated(Math.hypot(v.x, v.y, v.z), position.y);

/** Wheels, brakes, and what a pilot on the ground may want to know. */
function groundNotes(f: HudFrame): string[] {
  const { flight: s, plane } = f;
  const out: string[] = [];
  const fixed = AIRCRAFT[s.type].gear.fixed ?? false;
  if (s.health.legs.some((l) => l <= 0)) out.push(t('Undercarriage broken: land on the belly'));
  else if (!fixed && s.gear > 0 && s.gear < LOCKED) out.push(t('Wheels moving'));
  else if (s.gear >= LOCKED && !plane.grounded) {
    const m = Math.max(0, Math.round(f.clearance - 1.8));
    out.push(
      fixed
        ? t('Landing, {m} m to the ground', { m })
        : t('Wheels down, {m} m to the ground', { m }),
    );
  }
  if (!plane.grounded) {
    // Only when it matters: low, or close to a ship.
    const near = f.ground.some((m) => TARGETS[m.thing.kind].on === 'sea' && m.distance < 6000);
    const note = near ? torpedoNote(f) : null;
    if (note) out.push(note);
    if (f.deck?.wheels)
      out.push(
        !fixed
          ? t('To land: throttle back, wheels and flaps down, and follow the signals')
          : f.room.touch
            ? t('To land: throttle back, hook and flaps down, and follow the signals')
            : t(
                'To land: throttle back, hook (key for the wheels) and flaps down, and follow the signals',
              ),
      );
    return out;
  }
  if (plane.still > 1 && f.home) {
    const done = serviceDone(plane);
    if (done > 0 && done < 1)
      out.push(t('The ground crew is at work: {p} %', { p: Math.round(done * 100) }));
    else out.push(t('Open the throttle to take off'));
  }
  return out;
}

/** What keeps a torpedo on its rack for now: null = it may go. */
export function torpedoNote(f: HudFrame): string | null {
  const load = AIRCRAFT[f.plane.type].bombs;
  const spec = load && BOMBS[load.bomb].torpedo;
  if (!spec || !hasTorpedo(f.plane)) return null;
  const { velocity } = f.flight;
  if (Math.hypot(velocity.x, velocity.z) > spec.fastest)
    return t('Torpedo: slow down below {v} km/h', {
      v: Math.floor((spec.fastest * 3.6) / 10) * 10,
    });
  if (f.clearance > spec.height) return t('Torpedo: go below {m} m', { m: spec.height });
  return null;
}

/** Speed, height and engine. */
function flightRows(f: HudFrame): Row[] {
  const s = f.flight;
  const spec = AIRCRAFT[s.type];
  const indicated = indicatedSpeed(s);
  const boost = s.boost && hasEmergency(spec);
  const rows: Row[] = [
    [
      t('Speed'),
      `${Math.round(indicated * 3.6)} km/h`,
      indicated > spec.limits.neverExceed * 0.95 ? DANGER : s.stall > 0.2 ? WARN : INK,
    ],
    [
      t('Altitude'),
      `${Math.round(s.position.y)} m`,
      f.clearance < 120 && s.velocity.y < -5 ? DANGER : INK,
    ],
    [
      t('Throttle'),
      f.plane.sensors
        ? throttleText(s)
        : boost && s.throttle > 0.97
          ? t('EMERGENCY')
          : `${Math.round(s.throttle * 100)} %`,
      boost ? WARN : INK,
    ],
    [
      airCooled(spec) ? t('Cylinders') : hasCoolant(spec) ? t('Coolant') : t('Engine|temperature'),
      `${Math.round(engineCelsius(spec, s.heat))} °C`,
      s.heat > 1 ? DANGER : s.heat > 0.93 ? WARN : INK,
    ],
    [t('Load'), `${fx(s.load, 1)} g`, Math.abs(s.blackout) > 0.35 ? WARN : INK],
  ];
  if (spec.engine.kind === 'jet') {
    // Nothing to cool, but fuel that runs out fast, and the speed of sound to watch.
    const fuel = s.fuel / spec.mass.fuel;
    rows[3] = [
      t('Fuel'),
      `${Math.round(s.fuel / 50) * 50} kg`,
      fuel < 0.12 ? DANGER : fuel < 0.25 ? WARN : INK,
    ];
    rows.splice(1, 0, ['Mach', fx(machOf(s), 2), INK]);
  }
  return rows;
}

/** The usual bombs are counted; a nuclear one is called by its name and power. */
function bombRow(p: HudFrame['plane']): Row {
  const { special, bombs } = p;
  if (special) return [BOMBS[special.weapon].name, `${bombs}× ${powerText(special.kt)}`, WARN];
  return [hasTorpedo(p) ? t('Torpedo') : t('Bombs'), String(bombs), INK];
}

/** What is left for the guns and under the wings. */
function weapons(f: HudFrame): Row[] {
  const spec = AIRCRAFT[f.plane.type];
  const rows: Row[] = [];
  spec.guns.forEach((gun, i) => {
    if (spec.guns.findIndex((o) => o.weapon === gun.weapon) !== i) return;
    const left = spec.guns.reduce(
      (sum, o, k) => sum + (o.weapon === gun.weapon ? f.plane.rounds[k]! : 0),
      0,
    );
    rows.push([WEAPONS[gun.weapon].name, String(left), left < 60 ? WARN : INK]);
  });
  rows.push(...gunner(f));
  rows.push(...weaponRows(f.plane, spec));
  if (f.plane.bombs > 0) rows.push(bombRow(f.plane));
  if (f.foreseen) rows.push([t('Escape'), ...escape(f.foreseen)]);
  return rows;
}

function gunner(f: HudFrame): Row[] {
  const spec = AIRCRAFT[f.plane.type];
  if (spec.turrets.length === 0) return [];
  const left = f.plane.rounds.slice(spec.guns.length).reduce((a, b) => a + b, 0);
  return [[t('Gunner'), String(left), left < 100 ? WARN : INK]];
}

function warningsOf(f: HudFrame): string[] {
  const { flight: s } = f;
  const spec = AIRCRAFT[s.type];
  const warnings: string[] = [];
  warnings.push(...jetWarnings(f.plane));
  const { damage } = f.plane;
  const jumps = spec.parachute ?? true;
  if (damage.fire > 0)
    warnings.push(jumps ? t('Fire! Dive to put it out, or jump') : t('Fire! Dive to put it out'));
  if (damage.coolantLeak > 0)
    warnings.push(airCooled(spec) ? t('Oil is leaking') : t('Coolant is leaking'));
  if (damage.fuelLeak > 0.04) warnings.push(t('Fuel is leaking'));
  if (s.health.engines.some((h) => h <= 0.05)) warnings.push(t('Engine dead'));
  if (s.pilot < 0.99) warnings.push(t('You are wounded'));
  if (s.stall > 0.3 && !f.plane.grounded) warnings.push(t('Stall'));
  if (s.starved > 0.35) warnings.push(t('Engine starved: stop pushing'));
  if (indicatedSpeed(s) > spec.limits.neverExceed * 0.95) warnings.push(t('Too fast'));
  warnings.push(...groundNotes(f));
  if (s.flaps > 0.02 && spec.wing.flap.to > 0 && !f.plane.sensors) warnings.push(t('Flaps'));
  if (s.airBrakes > 0.02) warnings.push(t('Dive brakes'));
  if (f.hurry) warnings.push(t('Time runs four times faster'));
  if (f.edge) warnings.push(t('You are leaving the battlefield: turn back'));
  return warnings;
}

/** The rows in the lower left corner; in the upper one, above the thumb, when fingers fly. */
export function drawInstruments(pen: Pen, f: HudFrame): void {
  const { g, height, width, room } = pen;
  const { touch } = room;
  // The panel in front of the pilot shows all of this itself, but on a phone it is too small to read.
  const flying = f.inside && !touch ? [] : flightRows(f);
  // On a phone the buttons tell what is left, and the load shows when the sight fades.
  const rows = touch ? [...flying.slice(0, -1), ...gunner(f)] : [...flying, ...weapons(f)];
  const step = touch ? 17 : 24;
  const x = touch ? room.left + CORNER : 26;
  let y = touch ? room.top + 14 : height - 26 - (rows.length - 1) * step;
  g.textBaseline = 'alphabetic';
  for (const [name, value, colour] of rows) {
    g.font = letters(room, 13);
    pen.text(name, x, y, 'rgba(244,240,226,0.9)');
    g.font = letters(room, 17, 600);
    pen.text(value, x + (touch ? 74 : 112), y, colour);
    y += step;
  }
  g.font = letters(room, 16, 600);
  g.textAlign = 'center';
  const wide = Math.max(200, width - 2 * (room.right + CLUSTER));
  const lines = touch ? warningsOf(f).flatMap((w) => wrap(g, w, wide)) : warningsOf(f);
  const [from, next] = touch ? [height * 0.62, 17] : [height * 0.72, 22];
  lines.forEach((w, i) => pen.text(w, width / 2, from + i * next, WARN));
  g.textAlign = 'left';
}

/** How far down the rows reach when fingers fly: the goals begin below them. */
export const instrumentsEnd = (f: HudFrame): number =>
  f.room.top + 14 + (flightRows(f).length - 1 + gunner(f).length) * 17;
