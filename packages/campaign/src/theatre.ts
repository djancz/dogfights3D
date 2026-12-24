import type { Side, TargetId } from '@df3d/aircraft';
import { vec } from '@df3d/shared';
import type { Placement } from '@df3d/sim';
import { DOVER, fromField, toWorld, type Field, type Ground } from '@df3d/world';

/** What stands and sails around the Strait of Dover in every battle. */
export interface TheatreOptions {
  /** Anti-aircraft guns, on land and on the escorts of the convoy. */
  guns: boolean;
  convoy: boolean;
}

/** Over the harbour of Dover, where most battles are fought. */
export const DOVER_ROADS = { x: -7500, z: -7500 };

export const CONVOY = { x: -3600, z: -4200, heading: 0.95, speed: 4.6 };

const place = (name: string): { x: number; z: number } => {
  const p = DOVER.places.find((q) => q.name === name)!;
  return toWorld(DOVER, p.latitude, p.longitude);
};

/** Two columns of steamers, a destroyer ahead and one behind. */
export function convoy(side: Side = 'allies', ships = 8): Placement[] {
  const { heading, speed } = CONVOY;
  const sin = Math.sin(heading);
  const cos = Math.cos(heading);
  const rows = Math.ceil(ships / 2);
  const ship = (kind: TargetId, across: number, back: number): Placement => ({
    kind,
    side,
    group: 'convoy',
    position: vec(CONVOY.x + across * cos - back * sin, 0, CONVOY.z + across * sin + back * cos),
    heading,
    speed,
  });
  return [
    { ...ship('destroyer', 0, -900), group: 'escort' },
    ...Array.from({ length: ships }, (_, i) =>
      ship('steamer', i % 2 ? 260 : -260, Math.floor(i / 2) * 560),
    ),
    { ...ship('destroyer', 0, rows * 560 + 160), group: 'escort' },
  ];
}

/** The four transmitter masts at Swingate and the huts between them. */
export function radarStation(): Placement[] {
  const { x, z } = place('Swingate');
  const at = (kind: TargetId, dx: number, dz: number): Placement => ({
    kind,
    side: 'allies',
    group: 'radar',
    position: vec(x + dx, 0, z + dz),
    heading: 0.3,
  });
  return [
    ...[0, 1, 2, 3].map((i) => ({ ...at('mast', i * 62, -i * 20), group: 'masts' })),
    at('radarHut', 35, 48),
    at('radarHut', 118, 26),
    at('radarHut', -90, -70),
  ];
}

/** Balloons over the harbour of Dover: their cables keep low raiders away. */
export function balloons(count = 12): Placement[] {
  const { x, z } = place('Dover');
  return Array.from({ length: count }, (_, i) => {
    // A loose spiral over harbour and town.
    const a = i * 2.4;
    const r = 260 + 340 * Math.sqrt(i);
    return {
      kind: 'balloon',
      side: 'allies',
      group: 'balloons',
      position: vec(x + 350 + Math.cos(a) * r, 950 + ((i * 137) % 420), z + 500 + Math.sin(a) * r),
      heading: 0.7,
    };
  });
}

/** Hangars, stores, vehicles and aircraft around a strip. */
export function airfield(f: Field, planes = 6): Placement[] {
  const edge = f.width / 2;
  const at = (kind: TargetId, along: number, across: number, turn = 0): Placement => {
    const p = fromField(f, along, across);
    return {
      kind,
      side: f.side,
      group: `field ${f.name}`,
      position: vec(p.x, 0, p.z),
      heading: f.heading + turn,
    };
  };
  const hangars = f.side === 'allies' ? [-190, -120, 130, 200] : [170];
  return [
    ...hangars.map((a) => at('hangar', a, edge + 46, Math.PI)),
    at('fuelStore', 30, edge + 52, Math.PI / 2),
    at('truck', -20, edge + 14, 0.4),
    at('truck', -90, -edge - 14, 1.2),
    // They stand in the pens, nose to the strip.
    ...PENS.slice(0, planes).map((a) => at('parkedPlane', a, -edge - 26, Math.PI / 2)),
  ];
}

/** Aircraft lined up beside a strip, ready to go. */
export function lineUp(f: Field, planes: number): Placement[] {
  return Array.from({ length: planes }, (_, i) => {
    const p = fromField(f, 40 + i * 26, f.width / 2 + 12);
    return {
      kind: 'parkedPlane',
      side: f.side,
      group: 'line',
      position: { x: p.x, y: 0, z: p.z },
      heading: f.heading + Math.PI / 2,
    };
  });
}

/** A field at the edge of the woods between Calais and Saint-Omer. */
export const RAMP = { x: 30_100, z: 24_600 };

const RAMP_GUNS: readonly (readonly [TargetId, number, number])[] = [
  ['mediumGun', -190, 60],
  ['lightGun', 130, -120],
  ['mediumGun', 210, 110],
  ['lightGun', -110, -170],
  ['lightGun', 40, 230],
  ['mediumGun', -40, -290],
  ['heavyGun', 420, 260],
  ['heavyGun', 470, 300],
];

/** Something at the launching site, so many metres east and south of the ramp. */
export const atRamp = (
  kind: TargetId,
  group: string,
  east: number,
  south: number,
  heading = 0,
): Placement => ({
  kind,
  side: 'axis',
  group,
  position: { x: RAMP.x + east, y: 0, z: RAMP.z + south },
  heading,
});

/** A launching ramp for flying bombs, its store, and up to eight guns around it. */
export function rampSite(guns: number): Placement[] {
  return [
    atRamp('ramp', 'ramp', 0, 0, -0.87),
    atRamp('fuelStore', 'ramp store', 95, 60, 0.7),
    atRamp('truck', 'ramp store', 60, 20, 1.1),
    atRamp('truck', 'ramp store', -45, 50, 0.3),
    ...RAMP_GUNS.slice(0, guns).map(([kind, x, z]) => atRamp(kind, 'ramp guns', x, z, x)),
  ];
}

/** Places of the pens along a strip. */
export const PENS = [-250, 150, -205, 195, -160, 240] as const;

function battery(
  side: Side,
  x: number,
  z: number,
  guns: readonly ('heavyGun' | 'mediumGun' | 'lightGun')[],
  group = 'guns',
): Placement[] {
  return guns.map((kind, i) => {
    const a = (i / guns.length) * Math.PI * 2 + x;
    const r = kind === 'heavyGun' ? 42 : 90;
    return {
      kind,
      side,
      group,
      position: vec(x + Math.cos(a) * r, 0, z + Math.sin(a) * r),
      heading: a,
    };
  });
}

/** Guns around harbours, towns and airfields on both sides of the Strait. */
export function defences(ground: Ground): Placement[] {
  const dover = place('Dover');
  const folkestone = place('Folkestone');
  const calais = place('Calais');
  const heavy = ['heavyGun', 'heavyGun', 'heavyGun', 'heavyGun'] as const;
  return [
    ...battery('allies', dover.x + 1500, dover.z - 900, heavy),
    ...battery('allies', dover.x - 1700, dover.z + 300, heavy),
    ...battery('allies', dover.x + 200, dover.z - 200, ['mediumGun', 'mediumGun', 'lightGun']),
    ...battery('allies', folkestone.x - 900, folkestone.z - 1200, ['mediumGun', 'mediumGun']),
    ...battery('axis', calais.x + 700, calais.z + 1500, heavy),
    ...battery('axis', calais.x - 2300, calais.z + 900, heavy),
    ...battery('axis', calais.x + 200, calais.z + 600, ['mediumGun', 'mediumGun', 'lightGun']),
    ...ground.fields.flatMap((f) => {
      const a = fromField(f, -f.length / 2 - 40, f.width / 2 + 60);
      const b = fromField(f, f.length / 2 + 40, -f.width / 2 - 60);
      return [
        ...battery(f.side, a.x, a.z, ['mediumGun', 'lightGun'], `guns ${f.name}`),
        ...battery(f.side, b.x, b.z, ['mediumGun', 'lightGun'], `guns ${f.name}`),
      ];
    }),
  ];
}

export function theatre(ground: Ground, o: TheatreOptions): Placement[] {
  const all = [
    ...(o.convoy ? convoy() : []),
    ...radarStation(),
    ...balloons(),
    ...ground.fields.flatMap((f) => airfield(f)),
    ...(o.guns ? defences(ground) : []),
  ];
  return all;
}
