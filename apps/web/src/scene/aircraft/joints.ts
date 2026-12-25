import type { FlightState } from '@df3d/sim';
import * as THREE from 'three';
import { mergeGeometries, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { surfacePiece, type Piece, type Plan } from './surface.ts';

const CREASE = 0.7;

export type Angle = (s: FlightState) => number;

interface Hinged {
  mesh: THREE.Object3D;
  axis: THREE.Vector3;
  /** Angle (rad) for a state of flight. */
  angle: Angle;
}

export function paint(g: THREE.BufferGeometry, colour: number): THREE.BufferGeometry {
  const flat = g.index ? toCreasedNormals(g, CREASE) : g;
  const c = new THREE.Color(colour);
  const n = flat.getAttribute('position').count;
  const colours = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) c.toArray(colours, i * 3);
  flat.setAttribute('color', new THREE.BufferAttribute(colours, 3));
  flat.deleteAttribute('uv');
  return flat;
}

/** Prepares a part for its livery: it remembers where it sat when the drawings were made. */
export function dress(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const flat = g.index ? toCreasedNormals(g, CREASE) : g;
  flat.deleteAttribute('uv');
  flat.setAttribute('aRest', flat.getAttribute('position').clone());
  return flat;
}

export const steps = (span: number, from: number): Pick<Piece, 'spanSteps' | 'chordSteps'> => ({
  spanSteps: Math.max(2, Math.round(span * 26)),
  chordSteps: from === 0 ? 12 : 4,
});

/** Meshes of the airframe, and the control surfaces that turn about their hinges. */
export class Joints {
  private readonly hinged: Hinged[] = [];

  move(s: FlightState): void {
    for (const h of this.hinged) h.mesh.setRotationFromAxisAngle(h.axis, h.angle(s));
  }

  solid(holder: THREE.Group, skin: THREE.Material, parts: THREE.BufferGeometry[]): void {
    const mesh = new THREE.Mesh(mergeGeometries(parts), skin);
    mesh.castShadow = mesh.receiveShadow = true;
    holder.add(mesh);
  }

  /** A control surface that turns about its hinge line, behind it or, on a leading edge, ahead. */
  hang(
    holder: THREE.Group,
    skin: THREE.Material,
    plan: Plan,
    side: 1 | -1,
    t0: number,
    t1: number,
    hinge: number,
    angle: Angle,
    ahead = false,
  ): void {
    const g = surfacePiece(plan, {
      side,
      t0: t0 + (ahead ? 0.0004 : 0.0015),
      t1: t1 - (ahead ? 0.0004 : 0.0015),
      c0: ahead ? 0 : hinge + 0.0015,
      c1: ahead ? hinge : 1,
      ...steps(t1 - t0, ahead ? 0 : hinge),
    });
    const at = (t: number): THREE.Vector3 =>
      new THREE.Vector3(side * t * plan.halfSpan, plan.y(t), plan.lead(t) + hinge * plan.chord(t));
    const [a, b] = side > 0 ? [at(t0), at(t1)] : [at(t1), at(t0)];
    this.pivot(holder, dress(g), skin, a, b, angle);
  }

  pivot(
    holder: THREE.Group,
    g: THREE.BufferGeometry,
    skin: THREE.Material,
    a: THREE.Vector3,
    b: THREE.Vector3,
    angle: Angle,
  ): void {
    g.translate(-a.x, -a.y, -a.z);
    const mesh = new THREE.Mesh(g, skin);
    mesh.position.copy(a);
    mesh.castShadow = mesh.receiveShadow = true;
    holder.add(mesh);
    this.hinged.push({ mesh, axis: b.clone().sub(a).normalize(), angle });
  }
}
