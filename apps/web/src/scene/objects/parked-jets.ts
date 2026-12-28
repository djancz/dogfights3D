import { AIRCRAFT, type AircraftId } from '@df3d/aircraft';
import { buildAirframe, swept } from '@df3d/sim';
import * as THREE from 'three';
import { loftBody, type Station } from '../aircraft/body.ts';
import { mirrored } from '../aircraft/hollow.ts';
import { upright } from '../aircraft/jet-frame.ts';
import { SHAPES } from '../aircraft/shapes.ts';
import { surfacePiece } from '../aircraft/surface.ts';
import { beam, box, paint, type Part } from '../land/parts.ts';

const v = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z);
const PIECE = { t0: 0, t1: 1, c0: 0, c1: 1, spanSteps: 6, chordSteps: 4 };
const DARK = 0x222426;
const COVER = 0x8c2f27;

interface Coat {
  top: number;
  tail: number;
}
const GREY: Coat = { top: 0x7b8389, tail: 0x666e75 };
const COATS: Partial<Record<AircraftId, Coat>> = {
  mig29: { top: 0x737d6b, tail: 0x7c8578 },
  su27: { top: 0x7e95a5, tail: 0x6a8496 },
  f35a: { top: 0x5f666b, tail: 0x5a6166 },
  mig21bis: { top: 0xa4abaa, tail: 0x959d9b },
  jas39c: { top: 0x8d969b, tail: 0x848d93 },
  su57: { top: 0x7b8890, tail: 0x5f6b73 },
};

/** The same part on the right and, when it does not stand in the middle, on the left as well. */
const both = (g: THREE.BufferGeometry, x: number): THREE.BufferGeometry[] =>
  x === 0 ? [g] : [g, mirrored(g)];

/** A parked fighter of the jet age: its outline in few triangles, with covers in the intakes. */
export function parkedJet(id: AircraftId): Part[] {
  const spec = AIRCRAFT[id];
  const shape = SHAPES[id];
  const jet = shape.jet!;
  const { top, tail: tailColour } = COATS[id] ?? GREY;
  const { gear, wing } = spec;
  const { standing, standingPitch } = buildAirframe(spec).gear;
  const hull = (s: readonly Station[], rings: number, x = 0, y = 0): THREE.BufferGeometry =>
    loftBody(s, rings, 12).translate(x, y, 0);
  const parts: Part[] = [
    paint(hull(shape.fuselage, 20), top),
    paint(hull(shape.canopy, 9), 0x343c40),
    ...jet.bodies.flatMap((b) =>
      both(hull(b.stations, 8, b.x, b.y), b.x ?? 0).map((g) => paint(g, top)),
    ),
  ];
  for (const { x, y, stations } of jet.intakes) {
    parts.push(...both(hull(stations, 9, x, y), x).map((g) => paint(g, top)));
    // Covers keep birds out.
    const lip = stations[0]!;
    const cover = new THREE.BoxGeometry(lip.half * 1.7, (lip.top - lip.bottom) * 0.85, 0.05);
    cover.translate(x, y + (lip.top + lip.bottom) / 2, lip.z - 0.02);
    parts.push(...both(cover, x).map((g) => paint(g, COVER)));
  }
  const { from, to, wide, narrow } = jet.nozzle;
  for (const m of spec.engine.mounts)
    parts.push(
      paint(
        new THREE.CylinderGeometry(narrow, wide, to - from, 14)
          .rotateX(Math.PI / 2)
          .translate(m.x, m.y, (from + to) / 2),
        0x3b3a39,
      ),
      paint(new THREE.CircleGeometry(narrow * 0.9, 14).translate(m.x, m.y, to + 0.01), 0x121212),
    );
  const { main, tail } = gear;
  // The legs give way under the weight.
  const squat = -standing - main.y;
  const wheel = (x: number, y: number, z: number, r: number, width: number): Part =>
    paint(
      new THREE.CylinderGeometry(r, r, width, 12)
        .rotateZ(Math.PI / 2)
        .translate(x, y + r + squat, z),
      0x1b1b1a,
    );
  for (const s of [1, -1] as const) {
    parts.push(paint(surfacePiece(shape.wing, { ...PIECE, side: s }), top));
    parts.push(
      paint(surfacePiece(shape.tailplane, { ...PIECE, t0: jet.slab.from, side: s }), tailColour),
    );
    parts.push(wheel(s * main.x, main.y, main.z, main.radius, 0.24));
    parts.push(
      beam(
        v(s * main.x, main.y + main.radius, main.z),
        v(s * main.x * 0.72, wing.rootY - 0.2, main.z - 0.15),
        0.075,
        0xb9bcbb,
      ),
    );
    // A missile on a rail under each wing.
    const x = wing.span * 0.31;
    const z = wing.quarterZ + swept(spec, x);
    parts.push(
      paint(
        new THREE.CylinderGeometry(0.075, 0.075, 2.9, 7)
          .rotateX(Math.PI / 2)
          .translate(s * x, wing.rootY - 0.42, z),
        0xb4b7b4,
      ),
      box(0.09, 0.3, 1.3, s * x, wing.rootY - 0.2, z, DARK),
    );
  }
  parts.push(wheel(0, tail.y, tail.z, tail.radius, 0.2));
  parts.push(beam(v(0, tail.y + tail.radius, tail.z), v(0, -0.15, tail.z + 0.1), 0.065, 0xb9bcbb));
  const { x, lean } = jet.fins;
  for (const s of x === 0 ? [1 as const] : ([1, -1] as const))
    parts.push(
      paint(
        upright(surfacePiece(shape.fin, { ...PIECE, side: 1 }), { x, y: shape.finBase }, lean, s),
        tailColour,
      ),
    );
  return parts.map((g) => g.rotateX(standingPitch).translate(0, standing, 0));
}
