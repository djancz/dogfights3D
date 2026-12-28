import { AIRCRAFT, type AircraftId } from '@df3d/aircraft';
import * as THREE from 'three';
import type { Shape } from '../plans.ts';
import type { Leg } from './gear.ts';
import { patch, plate } from './jet-parts.ts';
import { bar, RUBBER, STEEL, wheel, type Trim } from './parts.ts';

type Point = readonly [number, number, number];

interface Undercarriage {
  /** Where the axle of the right main wheel lies when the leg is folded. */
  stow: Point;
  /** Hinge of the nose leg, and the place of its folded axle, on the middle line. */
  nose: { pivot: Point; stow: Point; twin?: boolean; flat?: boolean };
  /**
   * Doors, given for the right side: the hinge line runs along the hull at x, y from one z to the
   * other, and the closed door reaches `wide` metres inwards (or outwards when negative).
   */
  doors: readonly { x: number; y: number; z: readonly [number, number]; wide: number }[];
  /** Dark openings in the skin below: in which hull, from where to where, and how far to each side. */
  wells: readonly {
    hull: 'fuselage' | 'belly' | 'intake';
    z: readonly [number, number];
    /** Angles from straight down (rad), positive to the right; those aside have a twin. */
    turn: readonly [number, number];
    /** How far (m) other hulls stand out over this one there. */
    lift?: number;
  }[];
}

const GEARS: Partial<Record<AircraftId, Undercarriage>> = {
  f16a: {
    stow: [0.38, -0.66, -0.75],
    nose: { pivot: [0, -0.86, -3.55], stow: [0, -0.66, -2.72], flat: true },
    doors: [
      { x: 0.62, y: -0.86, z: [-1, 0.68], wide: 0.56 },
      { x: 0.2, y: -0.945, z: [-3.5, -2.35], wide: 0.38 },
    ],
    wells: [
      { hull: 'intake', z: [-0.95, 0.65], turn: [0.05, 0.85] },
      { hull: 'intake', z: [-3.5, -2.35], turn: [-0.22, 0.22] },
    ],
  },
  mig29: {
    stow: [1.2, 0.03, -0.75],
    nose: { pivot: [0, -0.16, -3.25], stow: [0, 0.16, -1.85], twin: true },
    doors: [
      { x: 1.62, y: -0.2, z: [-0.95, 0.55], wide: 0.4 },
      { x: 0.24, y: -0.2, z: [-3.2, -1.7], wide: 0.23 },
    ],
    wells: [{ hull: 'fuselage', z: [-3.2, -1.7], turn: [-0.42, 0.42] }],
  },
  su27: {
    stow: [1.6, 0, -0.85],
    nose: { pivot: [0, -0.24, -5.55], stow: [0, 0, -7.2] },
    doors: [
      { x: 2.12, y: -0.24, z: [-1.1, 0.7], wide: 0.6 },
      { x: 0.24, y: -0.38, z: [-7.1, -5.6], wide: 0.46 },
    ],
    wells: [{ hull: 'fuselage', z: [-7.1, -5.6], turn: [-0.32, 0.32] }],
  },
  f35a: {
    stow: [1.12, -0.52, -0.6],
    nose: { pivot: [0, -0.7, -4.35], stow: [0, -0.3, -5.6] },
    doors: [
      { x: 1.58, y: -0.82, z: [-0.95, 0.75], wide: 0.72 },
      { x: 0.27, y: -0.74, z: [-5.5, -4.1], wide: 0.26 },
    ],
    wells: [
      { hull: 'belly', z: [-0.95, 0.7], turn: [0.45, 0.95], lift: 0.1 },
      { hull: 'fuselage', z: [-5.5, -4.1], turn: [-0.3, 0.3] },
    ],
  },
  f15c: {
    stow: [1.1, -0.5, -0.7],
    nose: { pivot: [0, -0.6, -4.75], stow: [0, -0.3, -6.1] },
    doors: [
      { x: 1.5, y: -0.82, z: [-1, 0.9], wide: 0.55 },
      { x: 0.22, y: -0.74, z: [-6.1, -4.6], wide: 0.22 },
    ],
    wells: [{ hull: 'fuselage', z: [-6.1, -4.6], turn: [-0.3, 0.3] }],
  },
  mig21bis: {
    stow: [0.42, -0.25, 0.2],
    nose: { pivot: [0, -0.55, -4.3], stow: [0, -0.25, -5.4] },
    doors: [
      { x: 0.62, y: -0.42, z: [-0.2, 0.9], wide: 0.35 },
      { x: 0.16, y: -0.62, z: [-5.5, -4.2], wide: 0.16 },
    ],
    wells: [
      { hull: 'fuselage', z: [-5.5, -4.2], turn: [-0.24, 0.24] },
      { hull: 'fuselage', z: [-0.15, 0.85], turn: [0.35, 0.95] },
    ],
  },
  jas39c: {
    stow: [0.75, -0.35, -0.6],
    nose: { pivot: [0, -0.55, -4.45], stow: [0, -0.35, -3.2], twin: true },
    doors: [
      { x: 0.9, y: -0.52, z: [-0.85, 0.85], wide: 0.42 },
      { x: 0.2, y: -0.62, z: [-4.4, -3.1], wide: 0.2 },
    ],
    wells: [{ hull: 'fuselage', z: [-4.4, -3.1], turn: [-0.32, 0.32] }],
  },
  su57: {
    stow: [1.9, -0.1, -0.6],
    nose: { pivot: [0, -0.42, -5.2], stow: [0, -0.15, -6.6], twin: true },
    doors: [
      { x: 2.45, y: -0.3, z: [-0.9, 0.9], wide: 0.65 },
      { x: 0.25, y: -0.48, z: [-6.6, -5.1], wide: 0.25 },
    ],
    wells: [{ hull: 'fuselage', z: [-6.6, -5.1], turn: [-0.34, 0.34] }],
  },
};

const LEG = 0xd2d5d3;
const HUB = 0x8f9391;

/**
 * The turn that brings `down` to `up`. With `flat` the leg twists on its way, so that the wheel ends
 * up lying on its side.
 */
function swing(
  down: THREE.Vector3,
  up: THREE.Vector3,
  flat: boolean,
): { axis: THREE.Vector3; fold: number } {
  if (!flat) return { axis: down.clone().cross(up).normalize(), fold: down.angleTo(up) };
  const frame = (along: THREE.Vector3, axle: THREE.Vector3): THREE.Matrix4 => {
    const a = along.clone().normalize();
    const b = axle.clone().addScaledVector(a, -axle.dot(a)).normalize();
    return new THREE.Matrix4().makeBasis(a, b, a.clone().cross(b));
  };
  const from = frame(down, new THREE.Vector3(1, 0, 0)).transpose();
  const turns = [1, -1].map((s) =>
    new THREE.Quaternion().setFromRotationMatrix(
      frame(up, new THREE.Vector3(0, s, 0)).multiply(from),
    ),
  );
  // Of the two sides it can lie on, the one that takes the shorter way.
  const q = turns[Math.abs(turns[0]!.w) > Math.abs(turns[1]!.w) ? 0 : 1]!;
  if (q.w < 0) q.set(-q.x, -q.y, -q.z, -q.w);
  return {
    axis: new THREE.Vector3(q.x, q.y, q.z).normalize(),
    fold: 2 * Math.acos(Math.min(1, q.w)),
  };
}

function tyre(at: THREE.Vector3, r: number, wide: number, side: number): Trim[] {
  const hub = (depth: number, radius: number): THREE.BufferGeometry =>
    new THREE.CylinderGeometry(radius, radius, depth, 22)
      .rotateZ(Math.PI / 2)
      .translate(at.x + side * 0.01, at.y, at.z);
  return [
    {
      geometry: wheel(0, 0, 0, r)
        .scale(wide / (r * 0.68), 1, 1)
        .translate(at.x, at.y, at.z),
      colour: RUBBER,
    },
    { geometry: hub(wide * 0.74, r * 0.56), colour: HUB },
    { geometry: hub(wide * 0.84, r * 0.2), colour: 0x3b3e3e },
  ];
}

function mainLeg(
  shape: Shape,
  main: { x: number; y: number; z: number; radius: number },
  g: Undercarriage,
  side: 1 | -1,
): Leg {
  const { pivot: p, wheelWidth } = shape.leg;
  const pivot = new THREE.Vector3(p.x * side, p.y, p.z);
  const axle = new THREE.Vector3(main.x * side, main.y + main.radius, main.z).sub(pivot);
  const stowed = new THREE.Vector3(g.stow[0] * side, g.stow[1], g.stow[2]).sub(pivot);
  const foot = axle.clone().add(new THREE.Vector3(-side * wheelWidth * 0.78, 0, 0));
  const knee = foot.clone().multiplyScalar(0.55);
  const parts: Trim[] = [
    ...tyre(axle, main.radius, wheelWidth, side),
    { geometry: bar({ x: 0, y: 0, z: 0 }, knee, 0.075, 0.068), colour: LEG },
    { geometry: bar(knee, foot, 0.048), colour: STEEL },
    { geometry: bar(foot, axle, 0.045), colour: STEEL },
    // Links that keep the wheel straight, and the brace in front.
    {
      geometry: bar(
        knee,
        foot
          .clone()
          .lerp(knee, 0.45)
          .add(new THREE.Vector3(0, 0, 0.13)),
        0.018,
      ),
      colour: LEG,
    },
    {
      geometry: bar(
        foot,
        foot
          .clone()
          .lerp(knee, 0.45)
          .add(new THREE.Vector3(0, 0, 0.13)),
        0.018,
      ),
      colour: LEG,
    },
    {
      geometry: bar(knee, { x: -side * 0.12, y: 0.02, z: -0.62 }, 0.032),
      colour: LEG,
    },
  ];
  return { pivot, ...swing(axle, stowed, true), parts };
}

function noseLeg(tail: { y: number; z: number; radius: number }, g: Undercarriage): Leg {
  const pivot = new THREE.Vector3(...g.nose.pivot);
  const axle = new THREE.Vector3(0, tail.y + tail.radius, tail.z).sub(pivot);
  const stowed = new THREE.Vector3(...g.nose.stow).sub(pivot);
  const r = tail.radius;
  const wide = r * 0.62;
  const top = axle.clone().add(new THREE.Vector3(0, r * 1.12, 0));
  const knee = top.clone().multiplyScalar(0.45);
  const parts: Trim[] = [
    { geometry: bar({ x: 0, y: 0, z: 0 }, knee, 0.062, 0.055), colour: LEG },
    { geometry: bar(knee, top, 0.04), colour: STEEL },
    { geometry: bar(knee, { x: 0, y: 0.02, z: Math.sign(stowed.z) * 0.6 }, 0.026), colour: LEG },
    {
      geometry: new THREE.CylinderGeometry(0.075, 0.075, 0.05, 18)
        .rotateX(Math.PI / 2)
        .translate(0.09, top.y + 0.2, top.z - 0.08),
      colour: 0xe8ead8,
    },
  ];
  if (g.nose.twin) {
    parts.push(
      ...[-1, 1].flatMap((s) =>
        tyre(axle.clone().add(new THREE.Vector3(s * 0.16, 0, 0)), r, wide * 0.85, s),
      ),
      { geometry: bar(top, axle, 0.036), colour: STEEL },
      {
        geometry: bar({ ...axle, x: -0.16 }, { ...axle, x: 0.16 }, 0.03),
        colour: STEEL,
      },
    );
  } else {
    parts.push(...tyre(axle, r, wide, 1));
    for (const s of [-1, 1]) {
      const arm = { x: s * (wide / 2 + 0.035), y: axle.y, z: axle.z };
      parts.push({ geometry: bar(arm, { ...arm, y: top.y }, 0.022), colour: STEEL });
    }
    parts.push({
      geometry: bar(
        { x: -wide / 2 - 0.05, y: top.y, z: top.z },
        { x: wide / 2 + 0.05, y: top.y, z: top.z },
        0.03,
      ),
      colour: STEEL,
    });
  }
  return { pivot, ...swing(axle, stowed, !!g.nose.flat), parts };
}

/** Left, right and nose leg, and the doors and wells that show as soon as they come down. */
export function jetGear(
  id: AircraftId,
  shape: Shape,
): { legs: Leg[]; doors: Leg[]; wells: Trim[] } {
  const { main, tail } = AIRCRAFT[id].gear;
  const g = GEARS[id]!;
  const inside = 0xc4c8c5;
  const doors = g.doors.flatMap((d) =>
    ([1, -1] as const).map((side): Leg => {
      const long = d.z[1] - d.z[0];
      const y = -Math.abs(d.wide);
      const corners = [
        [0, 0, 0],
        [0, 0, long],
        [0, y, long],
        [0, y, 0],
      ] as const;
      const closes = d.wide > 0 ? -side : side;
      return {
        pivot: new THREE.Vector3(side * d.x, d.y, d.z[0]),
        axis: new THREE.Vector3(0, 0, closes),
        fold: Math.PI / 2,
        parts: [
          { geometry: plate(corners, 0.02), colour: shape.leg.door },
          {
            geometry: plate(corners, 0.004)
              .scale(1, 0.86, 0.9)
              .translate(closes * 0.013, -0.04, long * 0.05),
            colour: inside,
          },
        ],
      };
    }),
  );
  const jet = shape.jet!;
  const hulls = {
    fuselage: shape.fuselage,
    belly: jet.bodies[0]!.stations,
    intake: jet.intakes[0]!.stations,
  };
  const wells = g.wells.flatMap(({ hull, z, turn: [a, b], lift }) =>
    (a < 0
      ? [[a, b]]
      : [
          [a, b],
          [-b, -a],
        ]
    ).map((t) => ({
      geometry: patch(hulls[hull], z, [t[0]! - Math.PI / 2, t[1]! - Math.PI / 2], lift ?? 0.008),
      colour: 0x171918,
    })),
  );
  return {
    legs: [mainLeg(shape, main, g, -1), mainLeg(shape, main, g, 1), noseLeg(tail, g)],
    doors,
    wells,
  };
}
