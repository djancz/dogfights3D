import { AIRCRAFT, type AircraftId } from '@df3d/aircraft';
import * as THREE from 'three';
import { loftBody } from '../body.ts';
import { loftHollow, mirrored } from '../hollow.ts';
import { upright } from '../jet-frame.ts';
import { drawnPlan, type Shape } from '../plans.ts';
import { surfacePiece } from '../surface.ts';
import { jetPilot, nozzle, patch, plate } from './jet-parts.ts';
import { pylons } from './jet-stores.ts';
import { bar, Bench, HOLE, hoop, rail, STEEL, type Trim } from './parts.ts';

const SIDES = [1, -1] as const;

/** Small fins below the hull. */
function belowFins(
  b: Bench,
  edges: readonly (readonly [number, number, number])[],
  span: number,
  at: { x: number; y: number },
  lean: number,
): void {
  const plan = drawnPlan({ span, straight: true, thickness: 0.04, edges });
  for (const side of SIDES)
    b.skinned.push(
      upright(
        surfacePiece(plan, { side: 1, t0: 0, t1: 1, c0: 0, c1: 1, spanSteps: 4, chordSteps: 8 }),
        at,
        lean,
        side,
        true,
      ),
    );
}

/** Pitot tube at the tip of the nose. */
function probe(b: Bench, y: number, from: number, to: number): void {
  const middle = to + (from - to) * 0.55;
  b.add(0x9a9e9e, bar({ x: 0, y, z: from }, { x: 0, y, z: middle }, 0.032, 0.02));
  b.add(STEEL, bar({ x: 0, y, z: middle }, { x: 0, y, z: to }, 0.012, 0.008));
}

/** Blade aerial standing on (or hanging from) the hull. */
const aerial = (x: number, y: number, z: number, high: number): THREE.BufferGeometry =>
  plate(
    [
      [x, y, z],
      [x, y, z + 0.24],
      [x, y + high, z + 0.3],
      [x, y + high, z + 0.18],
    ],
    0.018,
  );

/** What the pilot looks at, seen from outside: panel hood, screens and the glass above them. */
function office({ eye }: Shape, wide: number, glass: boolean): Trim[] {
  const parts: Trim[] = [];
  const add = (colour: number, ...list: THREE.BufferGeometry[]): void => {
    for (const geometry of list) parts.push({ geometry, colour });
  };
  const z = eye.z - 0.62;
  add(
    0x17191a,
    new THREE.BoxGeometry(wide, 0.24, 0.34).translate(0, eye.y - 0.36, z),
    new THREE.CylinderGeometry(wide / 2, wide / 2, 0.36, 20, 1, false, -Math.PI / 2, Math.PI)
      .rotateX(-Math.PI / 2)
      .scale(1, 0.3, 1)
      .translate(0, eye.y - 0.24, z),
  );
  if (!glass) return parts;
  add(0x232627, new THREE.BoxGeometry(0.16, 0.08, 0.2).translate(0, eye.y - 0.16, z));
  for (const s of SIDES)
    add(
      0x232627,
      plate(
        [
          [s * 0.085, eye.y - 0.16, z - 0.06],
          [s * 0.085, eye.y - 0.16, z + 0.06],
          [s * 0.085, eye.y + 0.03, z + 0.0],
          [s * 0.085, eye.y + 0.03, z - 0.05],
        ],
        0.008,
      ),
    );
  return parts;
}

function falcon(b: Bench, shape: Shape): void {
  const { canopy, fuselage, jet } = shape;
  const FRAME = 0x6d7478;
  // One piece of glass without a frame ahead; a bow behind the seat parts it from the rear window.
  b.add(FRAME, hoop(canopy, -3.62, 0.09));
  for (const a of [0.02, Math.PI - 0.02]) b.add(FRAME, ...rail(canopy, a, -5.95, -2.6));
  probe(b, -0.185, -8.6, -9.5);
  belowFins(
    b,
    [
      [0, 1.88, 3.45],
      [1, 2.3, 3.42],
    ],
    0.66,
    { x: 0.56, y: -0.68 },
    0.26,
  );
  // Port of the gun in the edge beside the cockpit, in its trough.
  b.add(
    HOLE,
    new THREE.SphereGeometry(1, 16, 10).scale(0.07, 0.06, 0.2).translate(-0.8, 0.27, -3.6),
  );
  // Splitter between hull and intake, and the strut in the middle of its mouth.
  const mouth = jet!.intakes[0]!.stations[0]!;
  b.add(
    0x9aa3a8,
    new THREE.BoxGeometry(1.04, 0.022, 1.5).translate(0, mouth.top + 0.02, mouth.z + 0.62),
  );
  b.add(
    0x7c858a,
    new THREE.BoxGeometry(0.3, 0.12, 1.3).translate(0, mouth.top + 0.08, mouth.z + 1),
  );
  // Speed brakes at the ends of the shelves beside the engine.
  for (const s of SIDES) {
    b.add(0x3a3f42, new THREE.BoxGeometry(0.4, 0.018, 0.02).translate(s * 0.84, 0, 5.63));
    b.add(0xd9dcd8, new THREE.SphereGeometry(0.035, 8, 6).translate(s * 0.79, -0.5, -3.9));
  }
  b.add(FRAME, aerial(0, 0.7, 0.55, 0.3), aerial(0, -0.95, -3.95 + 0.4, -0.22));
  // Round window of the refuelling port.
  b.add(0x767f84, patch(fuselage, [-0.5, 0.1], [Math.PI / 2 - 0.2, Math.PI / 2 + 0.2], 0.004));
  b.add(0x303436, new THREE.BoxGeometry(0.26, 0.1, 0.2).translate(0, 1.0, 5.58));
}

function fulcrum(b: Bench, shape: Shape): void {
  const { canopy, fuselage, finBase, fin, jet } = shape;
  const FRAME = 0x6b787a;
  b.add(FRAME, hoop(canopy, -5.36, 0.09), hoop(canopy, -3.78, 0.08), hoop(canopy, -6.12, 0.05));
  for (const a of [0.03, Math.PI - 0.03]) b.add(FRAME, ...rail(canopy, a, -6.1, -3.75));
  probe(b, -0.07, -9.05, -10.2);
  // Glass ball of the infrared sensor ahead of the windscreen, on the right.
  b.add(0x5d686a, new THREE.CylinderGeometry(0.08, 0.1, 0.1, 18).translate(0.13, 0.78, -6.45));
  b.add(0x14202a, new THREE.SphereGeometry(0.08, 18, 12).translate(0.13, 0.83, -6.45));
  // Gun in the root of the left edge.
  b.add(
    0x4a4f50,
    bar({ x: -0.72, y: 0.24, z: -4.05 }, { x: -0.72, y: 0.24, z: -4.55 }, 0.075, 0.06),
  );
  b.add(HOLE, bar({ x: -0.72, y: 0.24, z: -4.54 }, { x: -0.72, y: 0.24, z: -4.57 }, 0.04));
  // Ramps inside of the intakes, hinged at the upper lip.
  const h = jet!.intakes[0]!;
  const lip = h.stations[0]!;
  for (const s of SIDES)
    b.add(
      0x7e898a,
      plate(
        [
          [s * (h.x - 0.33), lip.top - 0.05, lip.z + 0.08],
          [s * (h.x + 0.33), lip.top - 0.05, lip.z + 0.08],
          [s * (h.x + 0.36), lip.top - 0.26, lip.z + 1.3],
          [s * (h.x - 0.36), lip.top - 0.26, lip.z + 1.3],
        ],
        0.02,
      ),
    );
  // Louvres of the upper intakes that breathe when the lower ones are shut on the ground.
  const edge = jet!.bodies[0]!.stations;
  for (const s of SIDES)
    for (let i = 0; i < 5; i++) {
      const z = -3.1 + i * 0.24;
      const turn = s > 0 ? ([0.72, 1.12] as const) : ([Math.PI - 1.12, Math.PI - 0.72] as const);
      b.add(0x3f484a, patch(edge, [z, z + 0.09], turn, 0.012));
    }
  b.add(FRAME, aerial(0, 1.12, -2.6, 0.32), aerial(0.12, -0.3, -6.6, -0.16));
  // Rods and lamps at the ends of the fins, and the housing of the brake parachute.
  for (const s of SIDES) {
    const up = 0.86 * fin.halfSpan;
    const x = s * (jet!.fins.x + up * Math.sin(jet!.fins.lean));
    b.add(
      STEEL,
      bar({ x, y: finBase + up, z: 5.5 }, { x, y: finBase + up, z: 6.05 }, 0.035, 0.012),
    );
  }
  b.add(
    0x2c3031,
    new THREE.CylinderGeometry(0.16, 0.16, 0.05, 18).rotateX(Math.PI / 2).translate(0, 0.09, 5.26),
  );
  b.add(0x59605f, patch(fuselage, [0.7, 1.3], [Math.PI / 2 - 0.5, Math.PI / 2 - 0.1], 0.005));
}

function flanker(b: Bench, shape: Shape): void {
  const { canopy, jet } = shape;
  const FRAME = 0x7e909c;
  b.add(FRAME, hoop(canopy, -7.62, 0.09), hoop(canopy, -5.5, 0.08), hoop(canopy, -8.5, 0.05));
  for (const a of [0.03, Math.PI - 0.03]) b.add(FRAME, ...rail(canopy, a, -8.45, -5.3));
  probe(b, -0.105, -12.5, -13.35);
  b.add(0x66757f, new THREE.CylinderGeometry(0.1, 0.12, 0.1, 18).translate(0, 1.06, -8.86));
  b.add(0x14202a, new THREE.SphereGeometry(0.1, 18, 12).translate(0, 1.12, -8.86));
  b.add(0x4a4f50, bar({ x: 0.88, y: 0.42, z: -4.7 }, { x: 0.88, y: 0.42, z: -5.35 }, 0.08, 0.06));
  b.add(HOLE, bar({ x: 0.88, y: 0.42, z: -5.34 }, { x: 0.88, y: 0.42, z: -5.37 }, 0.04));
  const h = jet!.intakes[0]!;
  const lip = h.stations[0]!;
  for (const s of SIDES)
    b.add(
      0x8796a0,
      plate(
        [
          [s * (h.x - 0.46), lip.top - 0.06, lip.z + 0.1],
          [s * (h.x + 0.46), lip.top - 0.06, lip.z + 0.1],
          [s * (h.x + 0.5), lip.top - 0.34, lip.z + 1.6],
          [s * (h.x - 0.5), lip.top - 0.34, lip.z + 1.6],
        ],
        0.025,
      ),
    );
  // Fins below the beams.
  belowFins(
    b,
    [
      [0, 3.4, 5.25],
      [1, 3.95, 5.12],
    ],
    0.95,
    { x: 2.12, y: -0.3 },
    0,
  );
  const edge = jet!.bodies[0]!.stations;
  for (const s of SIDES)
    for (let i = 0; i < 5; i++) {
      const z = -2.3 + i * 0.24;
      const turn = s > 0 ? ([0.75, 1.05] as const) : ([Math.PI - 1.05, Math.PI - 0.75] as const);
      b.add(0x5b6a74, patch(edge, [z, z + 0.08], turn, 0.01));
    }
  b.add(FRAME, aerial(0, 1.38, -2.9, 0.34), aerial(0, -0.5, -9.2, -0.16));
  b.add(0x33383a, new THREE.SphereGeometry(0.05, 10, 8).scale(1, 1, 2).translate(0, -0.105, 9.4));
}

/** Smooth bump that parts the slow air at the hull from the air for the engine. */
const bump = (side: number): THREE.BufferGeometry =>
  loftBody(
    [
      { z: -0.75, top: 0.03, bottom: -0.03, half: 0.02 },
      { z: -0.4, top: 0.22, bottom: -0.25, half: 0.12 },
      { z: 0.05, top: 0.33, bottom: -0.37, half: 0.2 },
      { z: 0.6, top: 0.34, bottom: -0.38, half: 0.2 },
      { z: 1.4, top: 0.2, bottom: -0.2, half: 0.08 },
    ],
    22,
    20,
  ).translate(side * 0.77, -0.12, -3.5);

function lightning(b: Bench, shape: Shape): void {
  const { canopy, fuselage } = shape;
  const FRAME = 0x53595c;
  // The hood swings forward as one piece; a bow inside of it carries the windscreen.
  b.add(FRAME, hoop(canopy, -5.28, 0.05));
  for (const a of [0.02, Math.PI - 0.02]) b.add(FRAME, ...rail(canopy, a, -6.2, -3.6));
  for (const s of SIDES) b.skinned.push(bump(s));
  // Faceted window of the sensor under the nose.
  const window = new THREE.CylinderGeometry(0.2, 0.17, 0.14, 5, 1).rotateY(Math.PI / 2);
  b.add(0x2a2320, window.scale(1, 1, 1.5).translate(0, -0.575, -6.3));
  // Fairing of the gun over the left intake, its door shut.
  b.skinned.push(
    loftBody(
      [
        { z: -2.1, top: 0.03, bottom: -0.05, half: 0.04 },
        { z: -1.5, top: 0.13, bottom: -0.12, half: 0.14 },
        { z: -0.2, top: 0.15, bottom: -0.14, half: 0.16 },
        { z: 1.2, top: 0.03, bottom: -0.05, half: 0.05 },
      ],
      20,
      16,
    ).translate(-1.02, 0.5, 0),
  );
  b.add(0x24282a, patch(fuselage, [-2.4, -2.2], [Math.PI / 2 - 0.2, Math.PI / 2 + 0.2], 0.004));
}

const JETS: Partial<
  Record<
    AircraftId,
    {
      build: (b: Bench, shape: Shape) => void;
      pylon: number;
      /** How far (rad) the seat leans back. */
      back: number;
      /** Width of the panel, and whether a glass stands on it. */
      panel: number;
      glass: boolean;
    }
  >
> = {
  f16a: { build: falcon, pylon: 0x9aa3a8, back: 0.5, panel: 0.6, glass: true },
  mig29: { build: fulcrum, pylon: 0x97a5a8, back: 0.25, panel: 0.62, glass: true },
  su27: { build: flanker, pylon: 0x9fb4c2, back: 0.25, panel: 0.74, glass: true },
  f35a: { build: lightning, pylon: 0x565c5f, back: 0.35, panel: 0.7, glass: false },
};

/** Everything of a jet but its fuselage, wings, tail and undercarriage. */
export function jetDetails(id: AircraftId, shape: Shape): Bench & { crew: Trim[] } {
  const b = new Bench();
  const jet = shape.jet!;
  for (const { stations, x = 0, y = 0 } of jet.bodies)
    for (const side of x === 0 ? [1] : SIDES)
      b.skinned.push(loftBody(stations, 44, 30).translate(side * x, y, 0));
  for (const h of jet.intakes) {
    const { outside, duct } = loftHollow(h);
    for (const side of h.x === 0 ? [1] : SIDES) {
      const on = (g: THREE.BufferGeometry): THREE.BufferGeometry => (side > 0 ? g : mirrored(g));
      b.skinned.push(on(outside));
      for (const d of duct) b.add(d.colour, on(d.geometry));
    }
  }
  for (const m of AIRCRAFT[id].engine.mounts) b.plain.push(...nozzle(m.x, m.y, jet.nozzle));
  const { build, pylon, back, panel, glass } = JETS[id]!;
  build(b, shape);
  pylons(id, shape, b, pylon);
  return Object.assign(b, { crew: [...jetPilot(shape.eye, back), ...office(shape, panel, glass)] });
}
