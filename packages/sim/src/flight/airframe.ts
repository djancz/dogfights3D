import type { AircraftSpec, DeckSpec, TailSpec } from '@df3d/aircraft';
import { clamp, degToRad, normalize, vec, type Vec3 } from '@df3d/shared';
import { buildGear, type Undercarriage } from './gear.ts';

/**
 * The aircraft cut into lifting surfaces. Every strip meets the air at its own
 * speed and angle, so roll damping, tip stall, spins and flight with half a wing
 * need no rules of their own.
 */
export type Part = 'leftWing' | 'rightWing' | 'tailplane' | 'fin' | 'fuselage';

export interface Surface {
  part: Part;
  /** Aerodynamic centre in body axes. */
  at: Vec3;
  /** Direction of positive lift. */
  normal: Vec3;
  area: number;
  /** Lift slope per radian, already reduced for the finite span. */
  slope: number;
  /** Angle of attack from zero lift when the body flies straight ahead. */
  rigging: number;
  clMax: number;
  /** Induced drag: CDi = induced · CL². */
  induced: number;
  /** Drag at the largest lift of a wing that lives from the vortices over it. */
  vortex?: number;
  /** Change of the effective angle (rad) for full controls and flaps. */
  aileron: number;
  elevator: number;
  rudder: number;
  flap: number;
  flapDrag: number;
  /** How far (m) behind `at` the lift of the flaps acts. */
  flapBack: number;
  /** Share of the surface standing in the slipstream. */
  slipstream: number;
  /** The tail flies in the downwash of the wing. */
  behindWing: boolean;
}

export interface Airframe {
  spec: AircraftSpec;
  surfaces: readonly Surface[];
  meanChord: number;
  aspect: number;
  wingSlope: number;
  /** Mean wing angle from zero lift for a body flying straight ahead. */
  wingRigging: number;
  /** Wing angle from zero lift at which the first strips stall. */
  stallAngle: number;
  /** Nose-up moment per unit of dynamic pressure for a full elevator, and so on. */
  elevatorPower: number;
  aileronPower: number;
  rudderPower: number;
  /** Steady roll rate per m/s of airspeed with full ailerons. */
  rollPerSpeed: number;
  /** Steady yaw moment per radian of sideslip and unit of dynamic pressure. */
  weathercock: number;
  /** What full flaps add to the mean angle of the wing. */
  flapAngle: number;
  /** Foreplanes carry their share: lift per radian and unit of dynamic pressure, and their full turn (rad). */
  foreplanes: { lift: number; turn: number } | null;
  gear: Undercarriage;
}

const STRIPS = 6;
const SECTION_SLOPE = 5.9;

const finite = (aspect: number, e: number): number =>
  SECTION_SLOPE / (1 + SECTION_SLOPE / (Math.PI * aspect * e));

const overlap = (a0: number, a1: number, b0: number, b1: number): number =>
  Math.max(0, Math.min(a1, b1) - Math.max(a0, b0)) / (a1 - a0);

/** The wings of an aircraft one by one; a monoplane has a single one. */
export const decksOf = ({ wing: w }: AircraftSpec): readonly DeckSpec[] =>
  w.decks ?? [
    {
      span: w.span,
      area: w.area,
      dihedralDeg: w.dihedralDeg,
      rootY: w.rootY,
      quarterZ: w.quarterZ,
      ailerons: true,
    },
  ];

/** Chord at a fraction of the half span, scaled so the wing has its real area. */
export function chordAt(
  spec: AircraftSpec,
  t: number,
  { span, area }: Pick<DeckSpec, 'span' | 'area'> = spec.wing,
): number {
  const { plan } = spec.wing;
  if (plan.kind === 'elliptic')
    return ((4 * area) / (Math.PI * span)) * Math.sqrt(Math.max(0, 1 - t * t));
  const root = (2 * area) / (span * (1 + plan.tipOverRoot));
  return root * (1 - t * (1 - plan.tipOverRoot));
}

/** How far (m) the quarter-chord line has run back at a distance from the middle. */
export const swept = ({ wing }: AircraftSpec, x: number): number =>
  wing.sweepDeg ? Math.abs(x) * Math.tan(degToRad(wing.sweepDeg)) : 0;

/** The same at the middle of the area. */
export function meanSweep(spec: AircraftSpec): number {
  if (!spec.wing.sweepDeg) return 0;
  let area = 0;
  let sum = 0;
  for (let k = 0; k < 40; k++) {
    const t = (k + 0.5) / 40;
    const chord = chordAt(spec, t);
    area += chord;
    sum += chord * swept(spec, (t * spec.wing.span) / 2);
  }
  return sum / area;
}

function wingStrips(spec: AircraftSpec, slope: number, induced: number): Surface[] {
  const w = spec.wing;
  const decks = decksOf(spec);
  const middle = decks.reduce((sum, d) => sum + d.area * d.quarterZ, 0) / w.area;
  const mean = meanSweep(spec);
  const strips: Surface[] = [];
  let aileronArm = 0;
  let damping = 0;
  for (let n = 0; n < decks.length * STRIPS; n++) {
    const deck = decks[Math.floor(n / STRIPS)]!;
    const i = n % STRIPS;
    const half = deck.span / 2;
    const dihedral = degToRad(deck.dihedralDeg);
    // A wing above or below the middle of the propeller meets less of the slipstream.
    const { engine } = spec;
    const aside = w.decks ? deck.rootY - engine.mounts[0]!.y : 0;
    const blades = engine.kind === 'jet' ? 0 : engine.propeller.diameter / 2;
    const prop = Math.sqrt(Math.max(0, blades ** 2 - aside * aside));
    const t0 = i / STRIPS;
    const t1 = (i + 1) / STRIPS;
    let area = 0;
    let moment = 0;
    for (let k = 0; k < 8; k++) {
      const t = t0 + ((k + 0.5) / 8) * (t1 - t0);
      const dA = (chordAt(spec, t, deck) * half * (t1 - t0)) / 8;
      area += dA;
      moment += dA * t * half;
    }
    const x = moment / area;
    const t = x / half;
    const slatted = w.slats ? overlap(t0, t1, 1 - w.slats.spanFraction, 1) : 0;
    const wash = spec.engine.mounts.reduce(
      (sum, m) =>
        sum + overlap(t0 * half, t1 * half, Math.max(0, m.x - prop * 0.92), m.x + prop * 0.92),
      0,
    );
    const aileron = deck.ailerons ? overlap(t0, t1, w.aileron.from, w.aileron.to) : 0;
    aileronArm += area * x * aileron;
    damping += area * x * x;
    strips.push({
      part: 'rightWing',
      at: vec(
        x,
        deck.rootY + x * Math.tan(dihedral),
        (w.decks ? deck.quarterZ - middle : 0) + swept(spec, x) - mean,
      ),
      normal: vec(-Math.sin(dihedral), Math.cos(dihedral), 0),
      area,
      slope,
      rigging: degToRad(w.incidenceDeg - w.washoutDeg * t - w.zeroLiftDeg),
      clMax: w.clMaxRoot + (w.clMaxTip - w.clMaxRoot) * t + slatted * (w.slats?.clMaxGain ?? 0),
      induced,
      ...(w.vortexDrag ? { vortex: w.vortexDrag } : {}),
      aileron,
      elevator: 0,
      rudder: 0,
      flap: (overlap(t0, t1, 0, w.flap.to) * w.flap.clGain) / slope,
      flapDrag: overlap(t0, t1, 0, w.flap.to) * w.flap.cdGain,
      flapBack: w.flap.back ?? 0,
      slipstream: wash,
      behindWing: false,
    });
  }
  // Ailerons sized so that the steady roll reaches the measured helix angle.
  const full = (1.12 * spec.controls.rollHelix * (2 / w.span) * damping) / aileronArm;
  for (const s of strips) s.aileron *= -full;
  const left = strips.map((s) => ({
    ...s,
    part: 'leftWing' as const,
    at: vec(-s.at.x, s.at.y, s.at.z),
    normal: vec(-s.normal.x, s.normal.y, 0),
    aileron: -s.aileron,
  }));
  return [...strips, ...left];
}

function tail(
  spec: TailSpec,
  part: 'tailplane' | 'fin',
  fullDeg: number,
  /** There is a propeller whose stream it stands in. */
  blown: boolean,
): Surface[] {
  const effect = 0.55 * degToRad(fullDeg);
  const base = {
    part,
    clMax: spec.clMax,
    rigging: 0,
    aileron: 0,
    flap: 0,
    flapDrag: 0,
    flapBack: 0,
  };
  if (part === 'fin') {
    const aspect = (1.55 * spec.span ** 2) / spec.area;
    return [
      {
        ...base,
        at: vec(0, spec.up, spec.back),
        // Lift to the right turns the nose left, so a right rudder pushes left.
        normal: vec(1, 0, 0),
        area: spec.area,
        slope: finite(aspect, 0.9),
        induced: 1 / (Math.PI * aspect * 0.9),
        elevator: 0,
        rudder: -effect,
        slipstream: blown ? 0.65 : 0,
        behindWing: false,
      },
    ];
  }
  const aspect = spec.span ** 2 / spec.area;
  const ahead = spec.back < 0;
  return [-1, 1].map((side) => ({
    ...base,
    at: vec((side * spec.span) / 4.4, spec.up, spec.back),
    normal: vec(0, 1, 0),
    area: spec.area / 2,
    slope: finite(aspect, 0.9),
    induced: 1 / (Math.PI * aspect * 0.9),
    // Pulling the stick pushes the tail down and foreplanes up.
    elevator: ahead ? effect : -effect,
    rudder: 0,
    slipstream: blown ? 0.7 : 0,
    behindWing: !ahead,
  }));
}

/** Downwash angle at the tail per unit of wing lift coefficient. */
export const downwash = (aspect: number): number => 1.75 / (Math.PI * aspect);

export function buildAirframe(spec: AircraftSpec): Airframe {
  const w = spec.wing;
  const aspect = w.span ** 2 / w.area;
  const slope = finite(aspect, w.efficiency);
  const wing = wingStrips(spec, slope, 1 / (Math.PI * aspect * w.efficiency));
  const blown = spec.engine.kind !== 'jet';
  const tailplane = tail(spec.tailplane, 'tailplane', spec.controls.elevatorDeg, blown);
  const fin = tail(spec.fin, 'fin', spec.controls.rudderDeg, blown);
  const total = wing.reduce((sum, s) => sum + s.area, 0);
  const meanChord = w.area / w.span;
  const mean = (f: (s: Surface) => number): number =>
    wing.reduce((sum, s) => sum + s.area * f(s), 0) / total;

  // Put the wing where the whole aircraft gets its static margin.
  const tailSlope = tailplane[0]!.slope;
  const washed = spec.tailplane.back < 0 ? 0 : downwash(aspect);
  const tailLift = spec.tailplane.area * tailSlope * (1 - washed * slope);
  const wingLift = w.area * slope;
  const wingBack =
    (spec.staticMargin * meanChord * (wingLift + tailLift) - tailLift * spec.tailplane.back) /
    wingLift;
  for (const s of wing) s.at.z += wingBack;

  // Rig the tailplane so that a free stick holds a fast cruise.
  const wingRigging = mean((s) => s.rigging);
  const cruise = 0.18;
  const body = cruise / slope - wingRigging;
  const tailAngle = -(w.area * cruise * wingBack) / (spec.tailplane.area * tailSlope);
  for (const s of tailplane) s.rigging = tailAngle / spec.tailplane.back - body + washed * cruise;

  const side: Surface = {
    part: 'fuselage',
    at: vec(0, 0, spec.fuselage.sideCentreBack),
    normal: vec(1, 0, 0),
    area: spec.fuselage.sideArea,
    slope: 0.9,
    rigging: 0,
    clMax: 0.5,
    induced: 0.4,
    aileron: 0,
    elevator: 0,
    rudder: 0,
    flap: 0,
    flapDrag: 0,
    flapBack: 0,
    slipstream: 0,
    behindWing: false,
  };

  const surfaces = [...wing, ...tailplane, ...fin, side];
  for (const s of surfaces) normalize(s.normal, s.normal);
  const sum = (f: (s: Surface) => number): number => surfaces.reduce((a, s) => a + f(s), 0);
  return {
    spec,
    surfaces,
    meanChord,
    aspect,
    wingSlope: slope,
    wingRigging,
    stallAngle: Math.min(...wing.map((s) => s.clMax / s.slope - (s.rigging - wingRigging))),
    elevatorPower: sum((s) => -s.area * s.slope * s.elevator * s.at.z),
    aileronPower: sum((s) => -s.area * s.slope * s.aileron * s.at.x),
    rudderPower: sum((s) => -s.area * s.slope * s.rudder * s.at.z),
    rollPerSpeed: (2 * spec.controls.rollHelix) / w.span,
    weathercock: sum((s) => s.normal.x ** 2 * s.area * s.slope * s.at.z),
    flapAngle: mean((s) => s.flap),
    foreplanes:
      spec.tailplane.back < 0
        ? { lift: spec.tailplane.area * tailSlope, turn: tailplane[0]!.elevator }
        : null,
    gear: buildGear(spec),
  };
}

/** Aileron effect left after the wing has twisted against them. */
export const twistLoss = (spec: AircraftSpec, dynamicPressure: number): number =>
  Math.max(0, 1 - dynamicPressure / (0.5 * 1.225 * spec.controls.aileronReversal ** 2));

/** Share of the full deflection the pilot can force against the air. */
export const authority = (fullTo: number, dynamicPressure: number): number =>
  clamp((0.5 * 1.225 * fullTo * fullTo) / Math.max(dynamicPressure, 1), 0, 1);
