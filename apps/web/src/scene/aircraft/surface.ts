import { lerp } from '@df3d/shared';
import * as THREE from 'three';

/**
 * Wings and tails as plan forms with an airfoil. A surface is cut into pieces along the
 * span and the chord, so ailerons, elevators and torn-off wing tips are meshes of their own.
 */
export interface Plan {
  halfSpan: number;
  /** All along the span as a fraction t of the half span. */
  chord(t: number): number;
  /** z of the leading edge. */
  lead(t: number): number;
  /** Height of the chord line. */
  y(t: number): number;
  thickness(t: number): number;
  /** Largest camber as a share of the chord, 40 % back. */
  camber: number;
  /** Nose-up twist in radians. */
  twist(t: number): number;
}

/** NACA four-digit section: height of the upper or lower side at a chord fraction. */
export function section(c: number, thickness: number, camber: number, upper: boolean): number {
  const half =
    5 *
    thickness *
    (0.2969 * Math.sqrt(c) -
      0.126 * c -
      0.3516 * c * c +
      0.2843 * c * c * c -
      0.1036 * c * c * c * c);
  const p = 0.4;
  const line =
    c < p
      ? (camber / (p * p)) * (2 * p * c - c * c)
      : (camber / ((1 - p) * (1 - p))) * (1 - 2 * p + 2 * p * c - c * c);
  return upper ? line + half : line - half;
}

export interface Piece {
  /** 1 = right half, −1 = left half. */
  side: 1 | -1;
  t0: number;
  t1: number;
  c0: number;
  c1: number;
  spanSteps: number;
  chordSteps: number;
}

const point = (plan: Plan, side: number, t: number, c: number, upper: boolean): number[] => {
  const chord = plan.chord(t);
  const h = section(c, plan.thickness(t), plan.camber, upper) * chord;
  const back = c * chord;
  const twist = plan.twist(t);
  const pivot = 0.25 * chord;
  const cos = Math.cos(twist);
  const sin = Math.sin(twist);
  const dz = back - pivot;
  return [
    side * t * plan.halfSpan,
    plan.y(t) + h * cos - dz * sin,
    plan.lead(t) + pivot + dz * cos + h * sin,
  ];
};

/** One closed piece of a surface. */
export function surfacePiece(plan: Plan, p: Piece): THREE.BufferGeometry {
  const chords: number[] = [];
  for (let i = 0; i <= p.chordSteps; i++) {
    const k = i / p.chordSteps;
    // Points crowd at the leading edge, where the section is round.
    chords.push(lerp(p.c0, p.c1, p.c0 === 0 ? 1 - Math.cos((k * Math.PI) / 2) : k));
  }
  const ring = [
    ...[...chords].reverse().map((c) => [c, true] as const),
    ...chords.slice(p.c0 === 0 ? 1 : 0).map((c) => [c, false] as const),
  ];
  const position: number[] = [];
  const index: number[] = [];
  const n = ring.length;
  for (let s = 0; s <= p.spanSteps; s++) {
    const t = lerp(p.t0, p.t1, s / p.spanSteps);
    for (const [c, upper] of ring) position.push(...point(plan, p.side, t, c, upper));
  }
  const quad = (a: number, b: number, c: number, d: number): void => {
    if (p.side < 0) index.push(a, b, d, a, d, c);
    else index.push(a, d, b, a, c, d);
  };
  for (let s = 0; s < p.spanSteps; s++)
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      quad(s * n + i, s * n + j, (s + 1) * n + i, (s + 1) * n + j);
    }
  // Ends: strips between the upper and the lower side.
  for (const [row, flip] of [
    [0, false],
    [p.spanSteps * n, true],
  ] as const) {
    const base = position.length / 3;
    for (let i = 0; i < n; i++)
      position.push(
        position[(row + i) * 3]!,
        position[(row + i) * 3 + 1]!,
        position[(row + i) * 3 + 2]!,
      );
    for (let i = 0; i < Math.floor(n / 2) - 0; i++) {
      const a = base + i;
      const b = base + i + 1;
      const c = base + n - 1 - i;
      const d = base + n - 2 - i;
      if (b >= d) {
        if (b === d) index.push(...(flip === p.side < 0 ? [a, b, c] : [a, c, b]));
        break;
      }
      if (flip === p.side < 0) index.push(a, b, d, a, d, c);
      else index.push(a, d, b, a, c, d);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setIndex(index);
  return g;
}
