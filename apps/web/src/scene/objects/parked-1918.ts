import { AIRCRAFT, type AircraftId } from '@df3d/aircraft';
import { degToRad, lerp } from '@df3d/shared';
import { buildAirframe, chordAt, decksOf } from '@df3d/sim';
import * as THREE from 'three';
import { loftBody } from '../aircraft/body.ts';
import { tailPlan } from '../aircraft/plans.ts';
import { SHAPES } from '../aircraft/shapes.ts';
import { surfacePiece, type Plan } from '../aircraft/surface.ts';
import { beam, paint, type Part } from '../land/parts.ts';

const v = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z);
const PIECE = { t0: 0, t1: 1, c0: 0, c1: 1, spanSteps: 8, chordSteps: 5 };

/** A parked scout, with the dimensions of each deck even before its outline is drawn. */
export function parked1918(id: AircraftId): Part[] {
  const spec = AIRCRAFT[id];
  const shape = SHAPES[id];
  const { wing, engine, gear, tailplane, fin } = spec;
  const { standing, standingPitch } = buildAirframe(spec).gear;
  const cloth = spec.side === 'allies' ? 0x77734d : 0x81765b;
  const frame = spec.side === 'allies' ? 0x61553a : 0x674b32;
  const { main, tail } = gear;
  const nose = engine.mounts[0]!.z;
  const back = nose + spec.length;
  const body = shape?.fuselage ?? [
    { z: nose, top: 0.35, bottom: -0.37, half: 0.35 },
    { z: nose + 0.45, top: 0.44, bottom: -0.46, half: 0.41 },
    { z: 0.65, top: 0.43, bottom: -0.45, half: 0.37 },
    { z: back - 1.1, top: 0.17, bottom: -0.22, half: 0.14 },
    { z: back - 0.12, top: 0.08, bottom: -0.11, half: 0.031 },
  ];
  const head = shape?.spinner?.base ?? nose;
  const parts: Part[] = [paint(loftBody(body, 19, 16), cloth)];
  if (shape?.canopy.length) parts.push(paint(loftBody(shape.canopy, 9, 10), 0x514b3c));
  else
    parts.push(
      paint(
        new THREE.SphereGeometry(1, 12, 6).scale(0.25, 0.067, 0.33).translate(0, 0.416, 0.67),
        0x322c25,
      ),
    );
  parts.push(
    paint(
      new THREE.CylinderGeometry(0.32, 0.41, 0.24, 16)
        .rotateX(Math.PI / 2)
        .translate(0, 0, head + 0.03),
      0x727169,
    ),
  );
  const tailShape = (span: number, area: number, z: number): Plan =>
    tailPlan({
      halfSpan: span,
      root: area / span,
      tip: (area * 0.44) / span,
      lead: z - 0.3,
      sweep: 0.28,
      y: 0.05,
      thickness: 0.058,
      roundness: 0.64,
    });
  const tailPlanform =
    shape?.tailplane ?? tailShape(tailplane.span / 2, tailplane.area / 2, tailplane.back);
  const finPlanform = shape?.fin ?? tailShape(fin.span, fin.area, fin.back);
  const decks = decksOf(spec).map((d) => {
    if (
      shape &&
      Math.abs(2 * shape.wing.halfSpan - d.span) < 0.01 &&
      Math.abs(shape.wing.y(0) - d.rootY) < 0.1
    )
      return shape.wing;
    const edge = (t: number): number =>
      Math.sqrt(Math.max(0.1, 1 - (Math.max(0, t - 0.85) / 0.15) ** 2));
    const chord = (t: number): number => chordAt(spec, t, d) * edge(t);
    const plan: Plan = {
      halfSpan: d.span / 2,
      chord,
      lead: (t) =>
        d.quarterZ - 0.25 * chordAt(spec, t, d) + 0.48 * (1 - edge(t)) * chordAt(spec, t, d),
      y: (t) => d.rootY + t * d.span * 0.5 * Math.tan(degToRad(d.dihedralDeg)),
      thickness: (t) => lerp(wing.thickness.root, wing.thickness.tip, t),
      camber: 0.018,
      twist: () => degToRad(wing.incidenceDeg),
    };
    return plan;
  });
  for (const s of [-1, 1] as const) {
    for (const d of decks) parts.push(paint(surfacePiece(d, { ...PIECE, side: s }), cloth));
    for (let i = 1; i < decks.length; i++) {
      const lower = decks[i - 1]!;
      const upper = decks[i]!;
      for (const [t, from, to] of [
        [0.17, 0.23, 0.19],
        [0.72, 0.23, 0.27],
        [0.72, 0.74, 0.7],
      ] as const) {
        const x = t * Math.min(lower.halfSpan, upper.halfSpan);
        const point = (plan: Plan, c: number): THREE.Vector3 => {
          const u = x / plan.halfSpan;
          return v(s * x, plan.y(u), plan.lead(u) + c * plan.chord(u));
        };
        parts.push(beam(point(lower, from), point(upper, to), 0.029, frame));
      }
    }
    parts.push(paint(surfacePiece(tailPlanform, { ...PIECE, side: s }), cloth));
    const wheel = v(s * main.x, main.y + main.radius, main.z);
    const leg = shape?.leg.pivot;
    parts.push(
      paint(
        new THREE.CylinderGeometry(main.radius, main.radius, 0.135, 14)
          .rotateZ(Math.PI / 2)
          .translate(wheel.x, wheel.y, wheel.z),
        0x34322d,
      ),
      paint(
        new THREE.CylinderGeometry(main.radius * 0.73, main.radius * 0.73, 0.145, 14)
          .rotateZ(Math.PI / 2)
          .translate(wheel.x, wheel.y, wheel.z),
        frame,
      ),
      beam(wheel, v(s * (leg?.x ?? 0.31), leg?.y ?? -0.31, leg?.z ?? main.z - 0.41), 0.052, frame),
      beam(wheel, v(s * 0.31, -0.36, main.z + 0.39), 0.041, frame),
    );
  }
  parts.push(
    paint(
      surfacePiece(finPlanform, { ...PIECE, side: 1 })
        .rotateZ(Math.PI / 2)
        .translate(0, shape?.finBase ?? 0.05, 0),
      cloth,
    ),
  );
  if (gear.skid)
    parts.push(
      beam(v(0, tail.y + 0.24, tail.z - 0.32), v(0, tail.y + 0.03, tail.z + 0.09), 0.047, frame),
    );
  if (engine.kind === 'jet') throw new Error(`${id} did not fly in 1918`);
  const { diameter, blades } = engine.propeller;
  for (let i = 0; i < blades; i++)
    parts.push(
      paint(
        new THREE.SphereGeometry(1, 10, 6)
          .scale(0.112, diameter / 4, 0.027)
          .translate(0, diameter / 4, 0)
          .rotateZ(0.83 + (i * Math.PI * 2) / blades)
          .translate(0, 0, head - 0.21),
        0x765034,
      ),
    );
  return parts.map((g) => g.rotateX(standingPitch).translate(0, standing, 0));
}
