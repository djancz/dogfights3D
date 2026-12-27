import type { Side, TargetId } from '@df3d/aircraft';
import { clamp, vec } from '@df3d/shared';
import type { Placement } from '@df3d/sim';
import { fromField, SOMME, toWorld, type Field, type Ground } from '@df3d/world';
import { PENS, placeOn, type Theatre } from './common.ts';

const place = (name: string): { x: number; z: number } => placeOn(SOMME, name);

/** The trenches as points of the world, from north to south. */
const LINE = SOMME.front!.line.map(([latitude, longitude]) => toWorld(SOMME, latitude, longitude));

/**
 * A place seen from the front: so many metres south of the middle of the battlefield along the line,
 * and so many behind the trenches of a side.
 */
export function behind(side: Side, south: number, back: number): { x: number; z: number } {
  const z = place('Morlancourt').z + south;
  // The allies looked east.
  return { x: trenches(z) + (side === 'allies' ? -back : back), z };
}

/** How far east the trenches are at this height of the map. */
function trenches(z: number): number {
  const i = Math.max(
    1,
    LINE.findIndex((p) => p.z > z),
  );
  const [a, b] = [LINE[i - 1]!, LINE[i]!];
  return a.x + ((b.x - a.x) * (z - a.z)) / (b.z - a.z);
}

const SIDES: readonly Side[] = ['allies', 'axis'];

/** Canvas hangars, lorries, and aircraft standing in the open. */
function flyingGround(f: Field): Placement[] {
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
  return [
    ...[-150, -95, 95, 150].map((a) => at('tentHangar', a, edge + 34, Math.PI)),
    at('fuelStore', 235, edge + 60, Math.PI / 2),
    at('truck', 20, edge + 16, 0.4),
    at('truck', -40, edge + 40, 1.7),
    ...PENS.slice(0, 4).map((a) => at('parkedPlane', a, -edge - 26, Math.PI / 2)),
  ];
}

/** Where the balloons of each side hang: metres south of Morlancourt, and behind the trenches. */
const BALLOONS = [
  { south: -9500, back: 5200 },
  { south: -2600, back: 4600 },
  { south: 4300, back: 5000 },
  { south: 10_500, back: 5600 },
] as const;

/** An observation balloon on its cable, the lorry with the winch, and the guns that watch over it. */
export function balloon(side: Side, n: number, guns: boolean): Placement[] {
  const { south, back } = BALLOONS[n]!;
  const { x, z } = behind(side, south, back);
  const group = `balloon ${side} ${n + 1}`;
  const on = (kind: TargetId, dx: number, dz: number, g = group): Placement => ({
    kind,
    side,
    group: g,
    position: vec(x + dx, 0, z + dz),
    heading: dx,
  });
  return [
    { ...on('kiteBalloon', 0, 0), position: vec(x, 1050 + ((n * 173) % 260), z), heading: 1.2 },
    on('truck', 8, 6, `winch ${group}`),
    ...(guns
      ? [
          on('gunPost', -170, 60, `guns ${group}`),
          on('gunPost', 150, -120, `guns ${group}`),
          on('gunPost', 40, 210, `guns ${group}`),
          on('archie', -260, -240, `guns ${group}`),
          on('archie', 280, 200, `guns ${group}`),
        ]
      : []),
  ];
}

/** Machine guns behind the trenches, and batteries of anti-aircraft guns farther back. */
function defences(ground: Ground): Placement[] {
  const guard = (kind: TargetId, side: Side, x: number, z: number): Placement => ({
    kind,
    side,
    group: 'guns',
    position: vec(x, 0, z),
    heading: x,
  });
  return SIDES.flatMap((side) => [
    ...Array.from({ length: 14 }, (_, i) => {
      const { x, z } = behind(side, -11_000 + i * 1700, 420 + ((i * 97) % 240));
      return guard('gunPost', side, x, z);
    }),
    ...Array.from({ length: 6 }, (_, i) => {
      const { x, z } = behind(side, -10_000 + i * 4000, 2300 + ((i * 531) % 900));
      return [guard('archie', side, x, z), guard('archie', side, x + 60, z + 45)];
    }).flat(),
    ...ground.fields
      .filter((f) => f.side === side)
      .flatMap((f) =>
        [-1, 1].flatMap((end) => {
          const p = fromField(f, end * (f.length / 2 + 50), end * (f.width / 2 + 60));
          return [
            { ...guard('gunPost', side, p.x, p.z), group: `guns ${f.name}` },
            { ...guard('archie', side, p.x + 70, p.z + 30), group: `guns ${f.name}` },
          ];
        }),
      ),
  ]);
}

export const FRONT: Theatre = {
  // Over the trenches between Morlancourt and the river.
  centre: behind('allies', 1500, 0),
  // Behind the allied lines, flying towards the front.
  tour: { ...behind('allies', 3000, 5000), y: 900, heading: 1.35 },
  prey: { allies: 'field Cappy', axis: 'field Bertangles' },
  // North and south of the drawn trenches the front goes on from their ends.
  holder: ({ x, z }) =>
    x < trenches(clamp(z, LINE[0]!.z, LINE[LINE.length - 1]!.z)) ? 'allies' : 'axis',
  things: (ground, o) => [
    ...ground.fields.flatMap(flyingGround),
    ...SIDES.flatMap((side) => BALLOONS.flatMap((_, n) => balloon(side, n, o.guns))),
    ...(o.guns ? defences(ground) : []),
  ],
};
