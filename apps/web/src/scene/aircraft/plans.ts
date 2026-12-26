import { AIRCRAFT, type AircraftId } from '@df3d/aircraft';
import { degToRad, lerp } from '@df3d/shared';
import { chordAt, swept } from '@df3d/sim';
import type { Opening, Station } from './body.ts';
import type { Hollow } from './hollow.ts';
import type { Plan } from './surface.ts';

/** What only jets have. */
export interface JetShape {
  /**
   * Hulls around the fuselage that wear the livery: edges running forward from the wings, booms
   * under the fins. Those with an `x` stand on both sides.
   */
  bodies: readonly { stations: readonly Station[]; x?: number; y?: number }[];
  /** Nacelles with an open mouth, given for the right side when they have an `x`. */
  intakes: readonly Hollow[];
  /** Foot of the right fin (or of the only one, at 0), and how far (rad) it leans outwards. */
  fins: { x: number; lean: number };
  /** Ends of the rudder as shares of the fin. */
  rudder: { from: number; to: number };
  /** The whole tailplane turns about a post at this z; it is seen from this share of its span on. */
  slab: { from: number; post: number };
  /** Nozzles: where the petals begin and end, with their radii, and how many there are. */
  nozzle: { from: number; to: number; wide: number; narrow: number; petals: number };
  /** Leading edge that droops: its share of the chord. */
  slat: number;
  /** Inner end of the flaps. */
  flapFrom: number;
  /** One surface works as flap and aileron. */
  flaperon: boolean;
  glass: number;
}

/** The look of an aircraft: outlines read from three-view drawings, in metres. */
export interface Shape {
  fuselage: readonly Station[];
  canopy: readonly Station[];
  /** Glass dome over a powered turret behind the canopy. */
  turretDome?: { y: number; z: number; radius: number };
  jet?: JetShape;
  openCockpit?: Opening;
  /** Where the observer stands: the middle of his ring, and its radius. */
  observer?: { z: number; ring: number };
  /** Ring of sheet metal around a radial engine; the hull begins behind the cylinders. */
  cowl?: { front: number; back: number; lip: number; radius: number };
  /** Engines outside of the fuselage: body of one nacelle around x = 0, and where they sit. */
  nacelle?: { stations: readonly Station[]; at: readonly number[] };
  /** Spinners sit on the engine mounts; z in body axes. Jets have none. */
  spinner?: {
    tip: number;
    base: number;
    radius: number;
    colour: number;
    /** A bare propeller hub in place of a spinner. */
    hubOnly?: boolean;
    /** Colour of a painted spiral. */
    spiral?: number;
  };
  wing: Plan;
  /** Lowest deck first. The main wing is still available as `wing`. */
  wings?: readonly { plan: Plan; ailerons: boolean; root: number }[];
  /** Flaps in two halves: the lower one lands, both together are the air brakes. */
  splitFlaps?: true;
  /** A separate brake on the lower face of each wing. */
  underwingBrake?: { from: number; to: number; chord: number };
  /** Share of the half span where the wing begins, for one that passes beside the cockpit. */
  wingFrom?: number;
  tailplane: Plan;
  /** The fin stands on edge: its span runs up from `finBase`. */
  fin: Plan;
  finBase: number;
  /** For an all-moving rudder, the z of its post. */
  rudderPost?: number;
  /** Chord fraction where the control surfaces are hinged. */
  hinge: { aileron: number; elevator: number; rudder: number; flap: number };
  aileron: { from: number; to: number };
  flapTo: number;
  /** Eye of the pilot. */
  eye: { x: number; y: number; z: number };
  /**
   * Main leg: its hinge on the right side, the way it folds, and the colour of its doors.
   * `up` pulls the wheel into the side of the hull, where it stays in sight.
   */
  leg: {
    pivot: { x: number; y: number; z: number };
    folds: 'outward' | 'inward' | 'back' | 'up';
    door: number;
    wheelWidth: number;
    spat?: true;
  };
}

export function wingPlan(
  id: AircraftId,
  o: {
    /** Share of the half span where a tapered wing starts to round off. */
    rounds?: number;
    /** The leading edge reaches forward at the root: how far (m), and to which share of the span. */
    glove?: { by: number; to: number };
  } = {},
): Plan {
  const spec = AIRCRAFT[id];
  const w = spec.wing;
  const quarter = (t: number): number => w.quarterZ + swept(spec, (t * w.span) / 2);
  const slope = Math.tan(degToRad(w.dihedralDeg));
  const round = w.plan.kind === 'taper';
  const rounds = o.rounds ?? 0.95;
  const tip = (t: number): number =>
    round && t > rounds
      ? Math.sqrt(Math.max(0.04, 1 - ((t - rounds) / (1 - rounds)) ** 2 * 0.96))
      : 1;
  const glove = (t: number): number =>
    o.glove && t < o.glove.to ? o.glove.by * (1 - t / o.glove.to) : 0;
  return {
    halfSpan: w.span / 2,
    chord: (t) => Math.max(chordAt(spec, Math.min(t, 0.9985)) * tip(t), 0.12) + glove(t),
    lead: (t) =>
      quarter(t) -
      glove(t) -
      0.25 * chordAt(spec, Math.min(t, 0.9985)) -
      0.5 * (tip(t) - 1) * chordAt(spec, Math.min(t, 1)),
    y: (t) => w.rootY + ((t * w.span) / 2) * slope,
    thickness: (t) => lerp(w.thickness.root, w.thickness.tip, t),
    camber: 0.02,
    twist: (t) => degToRad(w.incidenceDeg - w.washoutDeg * t),
  };
}

/** The upper or lower half of the trailing edge, for flaps that open both ways. */
export const halfOf = (p: Plan, upper: boolean): Plan => ({
  ...p,
  camber: 0,
  y: (t) => p.y(t) + (upper ? 0.0035 : -0.0035) * p.chord(t),
  thickness: (t) => p.thickness(t) * 0.42,
});

/** Rounded plan form used for tail surfaces. */
export function tailPlan(o: {
  halfSpan: number;
  root: number;
  tip: number;
  lead: number;
  sweep: number;
  y: number;
  thickness: number;
  roundness: number;
}): Plan {
  const shrink = (t: number): number =>
    Math.sqrt(Math.max(0.03, 1 - Math.max(0, (t - o.roundness) / (1 - o.roundness)) ** 2));
  const chord = (t: number): number => lerp(o.root, o.tip, t) * shrink(t);
  return {
    halfSpan: o.halfSpan,
    chord,
    lead: (t) => o.lead + o.sweep * t + (lerp(o.root, o.tip, t) - chord(t)) * 0.45,
    y: () => o.y,
    thickness: () => o.thickness,
    camber: 0,
    twist: () => 0,
  };
}

/** Plan form read from a drawing: leading and trailing edge at a few heights. */
export function drawnPlan(o: {
  span: number;
  /** [share of the span, z of the leading edge, z of the trailing edge] */
  edges: readonly (readonly [number, number, number])[];
  thickness: number;
  /** Straight lines from height to height instead of a curve. */
  straight?: boolean;
  /** Height of a tailplane at its root, and how much its tips hang below. */
  y?: number;
  droop?: number;
}): Plan {
  const at = (t: number, k: 1 | 2): number => {
    const e = o.edges;
    let i = 0;
    while (i < e.length - 2 && t > e[i + 1]![0]) i++;
    if (o.straight) return lerp(e[i]![k], e[i + 1]![k], (t - e[i]![0]) / (e[i + 1]![0] - e[i]![0]));
    const [a, b, c, d] = [i - 1, i, i + 1, i + 2].map(
      (n) => e[Math.min(e.length - 1, Math.max(0, n))]!,
    );
    const u = (t - b![0]) / (c![0] - b![0]);
    const slope = (p: readonly number[], q: readonly number[]): number =>
      q[0] === p[0] ? 0 : ((q[k]! - p[k]!) / (q[0]! - p[0]!)) * (c![0] - b![0]);
    const m0 = slope(a!, c!);
    const m1 = slope(b!, d!);
    const u2 = u * u;
    const u3 = u2 * u;
    return (
      (2 * u3 - 3 * u2 + 1) * b![k] +
      (u3 - 2 * u2 + u) * m0 +
      (3 * u2 - 2 * u3) * c![k] +
      (u3 - u2) * m1
    );
  };
  return {
    halfSpan: o.span,
    chord: (t) => Math.max(at(t, 2) - at(t, 1), 0.05),
    lead: (t) => at(t, 1),
    y: (t) => (o.y ?? 0) - (o.droop ?? 0) * t,
    thickness: () => o.thickness,
    camber: 0,
    twist: () => 0,
  };
}
