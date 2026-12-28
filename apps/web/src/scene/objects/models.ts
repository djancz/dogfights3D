import { AIRCRAFT, fighterOf, type Side, type TargetId, type Year } from '@df3d/aircraft';
import { buildAirframe } from '@df3d/sim';
import * as THREE from 'three';
import { loftBody } from '../aircraft/body.ts';
import { SHAPES } from '../aircraft/shapes.ts';
import { surfacePiece } from '../aircraft/surface.ts';
import { mast } from '../land/mast.ts';
import { beam, box, paint, type Part } from '../land/parts.ts';
import { archie, fuel1918, gunPost, lorry1918, tentHangar } from './field-1918.ts';
import { gun1989, lorry1989, shelter, tankFarm } from './field-1989.ts';
import { kiteBalloon } from './kite-balloon.ts';
import { parked1918 } from './parked-1918.ts';
import { enterprise, lightCruiser, shokaku, usDestroyer } from './carriers.ts';
import { battleship, fleetDestroyer, transport } from './fleet.ts';
import { parkedJet } from './parked-jets.ts';
import { destroyer, steamer } from './ships.ts';

const v = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z);

/** Hangar with a round roof; its doors look along +x. */
function hangar(): Part[] {
  const roof = new THREE.CylinderGeometry(17, 17, 52, 14, 1, false, 0, Math.PI)
    .rotateZ(Math.PI / 2)
    .scale(1, 0.52, 1);
  return [
    paint(roof.translate(0, 6, 0), 0x4a5038),
    box(52, 7, 33, 0, 3, 0, 0x6a6650),
    box(0.6, 8, 24, 26.2, 4, 0, 0x2d2f2a),
  ];
}

function lorry(): Part[] {
  const cover = new THREE.CylinderGeometry(1.05, 1.05, 3.7, 10, 1, false, 0, Math.PI)
    .rotateZ(Math.PI / 2)
    .rotateY(Math.PI / 2);
  return [
    box(2, 0.45, 6.2, 0, 0.9, 0, 0x2c2e28),
    box(1.9, 1.5, 1.5, 0, 1.75, -2.2, 0x4d523e),
    box(1.6, 0.8, 0.9, 0, 1.35, -3, 0x4d523e),
    box(2.1, 0.8, 3.8, 0, 1.45, 1.1, 0x565a43),
    paint(cover.translate(0, 1.85, 1.1), 0x6a6a4e),
    ...[-2.3, 1.7].flatMap((z) => [-0.95, 0.95].map((x) => tyre(x, 0.48, z, 0.48, 0.3))),
  ];
}

const tyre = (x: number, y: number, z: number, r: number, wide: number): Part =>
  paint(
    new THREE.CylinderGeometry(r, r, wide, 12).rotateZ(Math.PI / 2).translate(x, y, z),
    0x191918,
  );

/** Three tanks lying in a bed of earth, and a stack of drums. */
function fuelStore(): Part[] {
  const parts: Part[] = [box(12.5, 1.4, 18.5, 0, 0.2, 0, 0x5c6339)];
  for (const x of [-3.4, 0, 3.4]) {
    const tank = new THREE.CapsuleGeometry(1.45, 11, 5, 14).rotateX(Math.PI / 2);
    parts.push(paint(tank.translate(x, 2.1, 0), 0x7a7f76));
  }
  for (let i = 0; i < 12; i++)
    parts.push(
      paint(
        new THREE.CylinderGeometry(0.3, 0.3, 0.9, 8).translate(
          -5.4 + (i % 6) * 0.7,
          1.35,
          8.2 + Math.floor(i / 6) * 0.7,
        ),
        0x7c3f28,
      ),
    );
  return parts;
}

/** Upper side of the fighters that stand around, seen from far away. */
const PARKED: Readonly<Record<1940 | 1942 | 1944 | 1952 | 1961, Readonly<Record<Side, number>>>> = {
  1940: { allies: 0x46483a, axis: 0x5a5e55 },
  1942: { allies: 0x5b6972, axis: 0x8e907a },
  1944: { allies: 0x4b5254, axis: 0x4b5254 },
  1952: { allies: 0xa9adab, axis: 0xa9adab },
  1961: { allies: 0xa9adab, axis: 0xa9adab },
};

/** A fighter of the side on its wheels, simple enough to stand there by the dozen. */
function parked(side: Side, year: Year, n: number): Part[] {
  const id = fighterOf(side, year, n);
  if (year === 1918) return parked1918(id);
  const spec = AIRCRAFT[id];
  const shape = SHAPES[id];
  if (shape.jet || year === 1989 || year === 2020) return parkedJet(id);
  const { spinner } = shape;
  const { standing, standingPitch } = buildAirframe(spec).gear;
  const top = PARKED[year][side];
  const dark = 0x1c1c1a;
  const parts: Part[] = [
    paint(loftBody(shape.fuselage, 18, 14), top),
    paint(loftBody(shape.canopy, 8, 10), 0x7f8c90),
  ];
  if (spinner)
    parts.push(
      paint(
        new THREE.ConeGeometry(spinner.radius, 0.6, 12)
          .rotateX(-Math.PI / 2)
          .translate(0, 0, spinner.base - 0.3),
        dark,
      ),
    );
  else
    for (const m of spec.engine.mounts)
      parts.push(
        paint(
          new THREE.CylinderGeometry(0.42, 0.34, 3.6, 12)
            .rotateX(-Math.PI / 2)
            .translate(m.x, m.y, m.z - 1.85),
          top,
        ),
      );
  if (shape.cowl) {
    const { front, radius } = shape.cowl;
    const deep = shape.fuselage[0]!.z - front;
    const ring = new THREE.CylinderGeometry(radius * 0.92, radius, deep, 14, 1, true)
      .rotateX(-Math.PI / 2)
      .translate(0, 0, front + deep / 2);
    const mouth = new THREE.CircleGeometry(radius * 0.9, 14).rotateY(Math.PI);
    parts.push(paint(ring, side === 'axis' ? 0x1d2125 : top));
    parts.push(paint(mouth.translate(0, 0, front + 0.06), dark));
  }
  const piece = { t0: 0, t1: 1, c0: 0, c1: 1, spanSteps: 7, chordSteps: 5 };
  for (const s of [1, -1] as const) {
    parts.push(paint(surfacePiece(shape.wing, { ...piece, side: s }), top));
    parts.push(paint(surfacePiece(shape.tailplane, { ...piece, side: s }), top));
    const { main } = spec.gear;
    parts.push(tyre(s * main.x, main.y + main.radius, main.z, main.radius, 0.18));
    parts.push(
      beam(
        v(s * main.x, main.y + main.radius, main.z),
        v(s * shape.leg.pivot.x, shape.leg.pivot.y, shape.leg.pivot.z),
        0.06,
        0x6f7a66,
      ),
    );
  }
  parts.push(
    paint(
      surfacePiece(shape.fin, { ...piece, side: 1 })
        .rotateZ(Math.PI / 2)
        .translate(0, shape.finBase, 0),
      side === 'axis' && year === 1940 ? 0xb08a2a : top,
    ),
  );
  const { engine } = spec;
  const { diameter, blades } =
    engine.kind === 'jet' ? { diameter: 0, blades: 0 } : engine.propeller;
  const r = diameter / 2;
  for (let i = 0; i < blades; i++)
    parts.push(
      paint(
        new THREE.BoxGeometry(0.2, r, 0.05)
          .translate(0, r / 2, 0)
          .rotateZ((i * Math.PI * 2) / blades + 0.4)
          .translate(0, 0, (spinner?.base ?? 0) - 0.2),
        dark,
      ),
    );
  return parts.map((g) => g.rotateX(standingPitch).translate(0, standing, 0));
}

function balloon(): Part[] {
  const silver = 0x9a9d9c;
  const hull = loftBody(
    [
      { z: -9.2, top: 0.5, bottom: -0.5, half: 0.5 },
      { z: -7.6, top: 2.3, bottom: -2.3, half: 2.3 },
      { z: -4, top: 3.6, bottom: -3.6, half: 3.5 },
      { z: 0, top: 3.6, bottom: -3.7, half: 3.6 },
      { z: 4.5, top: 2.7, bottom: -2.9, half: 2.7 },
      { z: 8, top: 1.3, bottom: -1.4, half: 1.3 },
      { z: 9.4, top: 0.3, bottom: -0.3, half: 0.3 },
    ],
    18,
    18,
  );
  const fin = (turn: number): Part =>
    paint(
      new THREE.SphereGeometry(1, 12, 8).scale(0.7, 2.5, 2.9).translate(0, 3.4, 7).rotateZ(turn),
      0x8b8f8f,
    );
  return [
    paint(hull, silver),
    fin(Math.PI),
    fin(Math.PI / 2.7),
    fin(-Math.PI / 2.7),
    // The cable runs on into the ground, whatever the height.
    beam(v(0, -3.6, -1), v(0, -1700, -1), 0.14, 0x4a4d4d),
  ];
}

function radarHut(): Part[] {
  return [
    box(13, 3.6, 7, 0, 1.9, 0, 0x77705c),
    box(14, 0.5, 8, 0, 3.9, 0, 0x55574a),
    box(16.5, 1.7, 0.9, 0, 0.8, -5.2, 0x8a7d5c),
    box(16.5, 1.7, 0.9, 0, 0.8, 5.2, 0x8a7d5c),
    box(1.2, 2.2, 0.2, 2, 1.3, -3.55, 0x2f332c),
  ];
}

function locomotive(): Part[] {
  const black = 0x26282a;
  const boiler = new THREE.CylinderGeometry(0.95, 0.95, 7, 16).rotateX(Math.PI / 2);
  return [
    box(2.6, 0.7, 11, 0, 1.1, -3, 0x1b1c1d),
    paint(boiler.translate(0, 2.6, -4.2), black),
    box(2.7, 2.2, 2.2, 0, 2.9, 0.5, black),
    box(3, 0.2, 2.8, 0, 4.1, 0.6, 0x1b1c1d),
    paint(new THREE.CylinderGeometry(0.3, 0.35, 0.9, 10).translate(0, 3.8, -7), black),
    paint(new THREE.SphereGeometry(0.4, 10, 8).translate(0, 3.6, -4), black),
    // tender
    box(2.7, 2.1, 5.6, 0, 2.1, 5, black),
    box(2.2, 0.5, 4.4, 0, 3.2, 5.2, 0x101010),
    ...[-6.6, -4.9, -3.2, -1.5, 3.4, 5, 6.6].flatMap((z) =>
      [-0.85, 0.85].map((x) => tyre(x, 0.7, z, 0.7, 0.14)),
    ),
  ];
}

function wagon(): Part[] {
  const roof = new THREE.CylinderGeometry(1.5, 1.5, 9, 10, 1, false, 0, Math.PI)
    .rotateZ(Math.PI / 2)
    .rotateY(Math.PI / 2)
    .scale(1, 0.35, 1);
  return [
    box(2.6, 0.5, 9.2, 0, 0.95, 0, 0x1f1f1e),
    box(2.75, 2.2, 8.8, 0, 2.2, 0, 0x5a3b2c),
    paint(roof.translate(0, 3.2, 0), 0x3d3c39),
    box(0.06, 1.9, 1.8, 1.4, 2.2, 0, 0x47301f),
    ...[-3.2, 3.2].flatMap((z) => [-0.8, 0.8].map((x) => tyre(x, 0.5, z, 0.5, 0.14))),
  ];
}

/** Inclined rails on concrete blocks, a flying bomb on them, and the hut where it is armed. */
function ramp(): Part[] {
  const parts: Part[] = [];
  const concrete = 0x8b897f;
  for (let i = 0; i < 9; i++) {
    const z = 17 - i * 5.4;
    const h = 0.7 + i * 0.52;
    parts.push(box(3, h, 1.2, 0, h / 2, z, concrete));
  }
  for (const x of [-0.7, 0.7]) parts.push(beam(v(x, 1, 19), v(x, 5.6, -28), 0.28, 0x3d4144));
  parts.push(box(7, 3.4, 9, 11, 1.7, 14, concrete), box(3.4, 2.4, 5, -9, 1.2, 9, concrete));
  for (const g of flyingBomb()) parts.push(g.rotateX(0.098).translate(0, 2.6, 13));
  return parts;
}

function flyingBomb(): Part[] {
  const grey = 0x4c5650;
  const tube = new THREE.CylinderGeometry(0.29, 0.22, 3.4, 14).rotateX(-Math.PI / 2);
  return [
    paint(
      loftBody(
        [
          { z: -3.6, top: 0.04, bottom: -0.04, half: 0.04 },
          { z: -3, top: 0.28, bottom: -0.28, half: 0.28 },
          { z: -1.9, top: 0.42, bottom: -0.42, half: 0.42 },
          { z: 1.2, top: 0.42, bottom: -0.42, half: 0.42 },
          { z: 3.5, top: 0.16, bottom: -0.16, half: 0.16 },
        ],
        14,
        16,
      ),
      grey,
    ),
    box(5.3, 0.13, 1.05, 0, 0, 0.1, grey),
    box(2, 0.08, 0.6, 0, 0.05, 3.1, grey),
    box(0.1, 1.05, 0.6, 0, 0.5, 3.1, grey),
    paint(tube.translate(0, 0.95, 2.4), 0x33383a),
    paint(
      new THREE.CylinderGeometry(0.2, 0.2, 0.05, 12).rotateX(Math.PI / 2).translate(0, 0.95, 4.12),
      0xff9a4a,
    ),
  ];
}

/** Ring of sandbags with a gun in the middle, its barrel raised. */
function gunSite(size: number, barrel: number, calibre: number, barrels: number): Part[] {
  const ring = new THREE.TorusGeometry(size, 0.55, 6, 18).rotateX(Math.PI / 2).scale(1, 1.5, 1);
  const iron = 0x3f453c;
  const parts = [
    paint(ring.translate(0, 0.45, 0), 0x8d8059),
    box(size * 0.5, 0.9, size * 0.5, 0, 0.7, 0, iron),
    box(size * 0.45, 0.5, size * 0.6, 0, 1.4, 0, iron),
  ];
  for (let i = 0; i < barrels; i++) {
    const x = (i - (barrels - 1) / 2) * 0.35;
    parts.push(beam(v(x, 1.4, 0.4), v(x, 1.4 + barrel * 0.78, 0.4 - barrel * 0.62), calibre, iron));
  }
  // Men of the crew.
  for (const [x, z] of [
    [size * 0.45, 0.6],
    [-size * 0.45, 0.5],
    [0.2, size * 0.5],
  ] as const)
    parts.push(
      paint(new THREE.CapsuleGeometry(0.22, 1.1, 3, 7).translate(x, 0.85, z), 0x5a5540),
      paint(new THREE.SphereGeometry(0.16, 7, 6).translate(x, 1.65, z), 0x6b6a55),
    );
  return parts;
}

/** Canvas over a ridge pole, bleached by sun and rain. */
function tent(): Part[] {
  const canvas = 0x77775a;
  const roof = new THREE.CylinderGeometry(1.75, 1.75, 8, 3, 1).rotateX(Math.PI / 2);
  return [
    paint(roof.rotateZ(Math.PI).scale(1.5, 0.95, 1).translate(0, 1.55, 0), canvas),
    box(4.4, 0.9, 7.8, 0, 0.45, 0, 0x6d6e52),
    box(1.1, 1.5, 0.1, 0, 0.85, -4, 0x2c2d24),
    ...[-3.9, 3.9].map((z) => beam(v(0, 0, z), v(0, 3.4, z), 0.05, 0x4d4030)),
  ];
}

/** Crates, sacks and drums in heaps, half under a tarpaulin. */
function supplies(): Part[] {
  const wood = [0x80693f, 0x8c7549, 0x6f5b37];
  const parts: Part[] = [];
  for (let i = 0; i < 22; i++) {
    const row = i % 11;
    const x = -2.9 + (row % 4) * 1.55;
    const z = -4.6 + Math.floor(row / 4) * 1.9 + (i > 10 ? 0.4 : 0);
    const y = i > 10 ? 1.55 : 0.5;
    parts.push(box(1.4, 1, 1.6, x + ((i * 7) % 5) * 0.05, y, z, wood[i % 3]!));
  }
  parts.push(box(6.4, 1.7, 4.6, 0, 0.85, 3.6, 0x5d6143), box(5.2, 0.5, 3.6, 0, 1.9, 3.6, 0x5d6143));
  for (let i = 0; i < 8; i++)
    parts.push(
      paint(
        new THREE.CylinderGeometry(0.3, 0.3, 0.9, 8).translate(3.9, 0.45, -4.6 + i * 0.72),
        0x4b5038,
      ),
    );
  return parts;
}
/** The two eras of jets look the same on the ground. */
const modern = (year: Year): boolean => year >= 1989;

const MODELS: Record<TargetId, (side: Side, year: Year, n: number) => Part[]> = {
  steamer,
  destroyer,
  mast: () => mast(110, 13),
  radarHut,
  balloon,
  kiteBalloon,
  locomotive,
  wagon,
  truck: (side, year) =>
    year === 1918 ? lorry1918(side) : modern(year) ? lorry1989(side) : lorry(),
  hangar: (side, year) => (modern(year) ? shelter(side) : hangar()),
  tentHangar,
  fuelStore: (side, year) =>
    year === 1918 ? fuel1918(side) : modern(year) ? tankFarm(side) : fuelStore(),
  archie,
  gunPost,
  parkedPlane: parked,
  parkedJet: parked,
  ramp,
  flyingBomb,
  heavyGun: (side, year) => (modern(year) ? gun1989.heavy(side) : gunSite(3, 4.6, 0.12, 1)),
  mediumGun: (side, year) => (modern(year) ? gun1989.medium(side) : gunSite(2.1, 2.6, 0.06, 1)),
  lightGun: (side, year) => (modern(year) ? gun1989.light(side) : gunSite(1.7, 1.7, 0.04, 2)),
  transport,
  fleetDestroyer,
  battleship,
  tent,
  supplies,
  enterprise,
  shokaku,
  lightCruiser,
  usDestroyer,
};

/** Parts of a kind around its own origin: x right, y up, z back. */
export const modelOf = (kind: TargetId, side: Side, year: Year, n = 0): Part[] =>
  MODELS[kind](side, year, n);
