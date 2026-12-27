import type { AircraftId } from '@df3d/aircraft';
import type { Shape } from '../plans.ts';
import { SHAPES } from '../shapes.ts';
import { lozenges, plywood, ribs, streaked } from './linen.ts';
import { guide, rings, type Point } from './marks.ts';
import { camouflage, type Drawing, type Extent, type Painter } from './sheet.ts';

const PC10 = '#574831';
const LINEN = '#c9b991';
const BLUE = '#839fa9';
const OLIVE = '#787a4b';
const GREEN = '#566249';
const MAUVE = '#76606b';
const RED = '#95362c';
const WHITE = '#dfd9c6';
const NAVY = '#263d60';

/** Printed linen of the last German summer, dark for the upper side and light for the lower one. */
const PRINT_DARK = ['#4d5a48', '#5a5570', '#3f5466', '#776f49', '#5d4f55'];
const PRINT_LIGHT = ['#a89a86', '#8fa39a', '#a48f9d', '#94a3ad', '#b0a57e'];
/** French colours of 1918: beige, chestnut, two greens and a little black. */
const FRENCH = {
  beige: '#a08a5e',
  brown: '#5f4432',
  green: '#4c5a38',
  dark: '#36402f',
  black: '#2a2926',
};

/** Large soft patches over the whole aircraft. */
const french = (x: number, z: number): string => {
  const a = Math.sin(z * 1.35 + x * 0.55) + 0.7 * Math.sin(x * 1.05 - z * 0.7 + 1.4);
  const b = Math.sin(x * 0.9 + z * 0.8 + 2.6) + 0.6 * Math.sin(z * 1.9 - x * 0.5);
  if (a > 0.75) return FRENCH.brown;
  if (a > 0.1) return b > 0.2 ? FRENCH.green : FRENCH.beige;
  if (b > 0.9) return FRENCH.black;
  return b > -0.25 ? FRENCH.dark : FRENCH.beige;
};

/** Red outside and blue in the middle, unlike the British one. */
const cocarde = (d: Drawing, at: Point, radius: number): void =>
  rings(d, at, [
    [radius, '#a3392f'],
    [radius * 0.68, WHITE],
    [radius * 0.36, '#3a5f94'],
  ]);

type British = 'camel' | 'se5a' | 're8';
type German = 'dr1' | 'albatros5a' | 'dfw5' | 'fokker7';
type Type = British | German | 'spad13';
const british = (id: Type): id is British => id === 'camel' || id === 'se5a' || id === 're8';
/** Where the roundel stands on the side of the hull. */
const ROUNDELS: Record<British, Point> = {
  camel: [1.33, -0.055],
  se5a: [1.56, -0.088],
  re8: [2.75, 0.06],
};

const extents: Record<Type, Extent> = {
  camel: { width: 9.2, length: 6.2, front: -2, top: 1.46, height: 2.55 },
  se5a: { width: 8.8, length: 7.1, front: -2.4, top: 1.54, height: 2.65 },
  dr1: { width: 7.8, length: 6.4, front: -2, top: 1.59, height: 2.7 },
  albatros5a: { width: 9.6, length: 7.9, front: -2.9, top: 1.59, height: 2.7 },
  re8: { width: 13.4, length: 9.3, front: -3, top: 1.75, height: 2.9 },
  dfw5: { width: 13.7, length: 8.6, front: -3, top: 1.75, height: 2.9 },
  spad13: { width: 8.7, length: 6.9, front: -2.4, top: 1.6, height: 2.7 },
  fokker7: { width: 9.5, length: 7.5, front: -2.5, top: 1.6, height: 2.75 },
};

function rectangle(d: Drawing, a: number, b: number, c: number, e: number, colour: string): void {
  d.fill(
    [
      [a, b],
      [c, b],
      [c, e],
      [a, e],
    ],
    colour,
  );
}

/** Early straight-arm crosses with broad white borders inside the angles. */
function bars(d: Drawing, [x, y]: Point, span: number, tall = span): void {
  for (const [thick, colour] of [
    [0.38, WHITE],
    [0.2, '#181b17'],
  ] as const) {
    rectangle(
      d,
      x - span / 2,
      y - (thick * tall) / 2,
      x + span / 2,
      y + (thick * tall) / 2,
      colour,
    );
    rectangle(
      d,
      x - (thick * span) / 2,
      y - tall / 2,
      x + (thick * span) / 2,
      y + tall / 2,
      colour,
    );
  }
}

function roundel(d: Drawing, at: Point, radius: number): void {
  rings(d, at, [
    [radius, NAVY],
    [radius * 0.66, WHITE],
    [radius * 0.33, RED],
  ]);
}

function patches(d: Drawing, start: number, end: number, front: number, back: number): void {
  rectangle(d, start, front, end, back, GREEN);
  d.fill(
    [
      [start, front],
      [start * 0.68, front],
      [start * 0.42, back],
      [start, back],
    ],
    MAUVE,
  );
  d.fill(
    [
      [-1.42, front],
      [0.67, front],
      [1.73, back],
      [-0.4, back],
    ],
    MAUVE,
  );
  d.fill(
    [
      [2.38, front],
      [end, front],
      [end, back],
      [3.51, back],
    ],
    MAUVE,
  );
}

function topColour(id: Type): string {
  if (british(id)) return PC10;
  if (id === 'spad13') return FRENCH.beige;
  return id === 'dr1' ? OLIVE : GREEN;
}

const belly = (id: Type): string => (british(id) || id === 'spad13' ? LINEN : BLUE);

/** Upright stripe of the rudder between two shares of its chord. */
function rudder(
  d: Drawing,
  { fin, finBase, hinge }: Pick<Shape, 'fin' | 'finBase' | 'hinge'>,
  c0: number,
  c1: number,
  colour: string,
): void {
  const stripe = (c: number): Point[] =>
    Array.from({ length: 25 }, (_, i) => {
      const t = i / 24;
      return [
        fin.lead(t) + (hinge.rudder + c * (1 - hinge.rudder)) * fin.chord(t),
        finBase + t * fin.halfSpan,
      ];
    });
  d.fill([...stripe(c0), ...stripe(c1).reverse()], colour);
}

function fuselage(id: Type, { tailplane, fin, finBase, hinge, fuselage }: Shape): Painter {
  const e = extents[id];
  const tail = e.front + e.length;
  const x = e.width / 2;
  const low = e.top - e.height;
  const top = topColour(id);
  return (view, d) => {
    if (view === 'above' || view === 'below') {
      const above = view === 'above';
      rectangle(d, -x, e.front, x, tail, above ? top : belly(id));
      if (id === 'dr1' && above) streaked(d, [-x, e.front], e.width, tail - e.front, 0.06);
      if (id === 'albatros5a') plywood(d, [-x, e.front], [x, tail], false);
      if (id === 'spad13' && above) camouflage(d, [-x, e.front], [x, tail], french);
      if (id === 'fokker7') {
        if (above) streaked(d, [-x, e.front], e.width, tail - e.front, 0.06);
        rectangle(d, -1.9, 2.75, 1.9, tail, WHITE);
      }
      if (id === 'camel') rectangle(d, -0.52, -1.35, 0.52, -0.94, '#91928c');
      if (id === 'dr1') rectangle(d, -1.4, 2.68, 1.4, tail, RED);
      if (id === 'albatros5a') patches(d, -1.8, 1.8, 3.33, tail);
      if (id === 'dfw5' && above) patches(d, -1.7, 1.7, e.front, tail);
      ribs(d, tailplane, 0.18, hinge.elevator);
      for (const s of [-1, 1])
        d.streak([s * 0.28, fuselage[0]!.z + 0.14], [s * 0.29, 0.6], 0.1, '34,26,19', 0.47);
      return;
    }

    rectangle(d, e.front, low, tail, e.top, top);
    if (id === 'albatros5a') plywood(d, [e.front, low], [tail, e.top], true);
    else {
      if (id === 'spad13')
        camouflage(d, [e.front, low], [tail, e.top], (z, y) =>
          french(y * (view === 'right' ? 1 : -1), z),
        );
      if (id === 'dr1' || id === 'fokker7') streaked(d, [e.front, low], e.length, e.height, -0.86);
      d.fill(
        [
          [e.front, low],
          [tail, low],
          [tail, -0.02],
          [2.4, -0.2],
          [0, -0.48],
          [e.front, -0.37],
        ],
        belly(id),
      );
    }
    if (id === 'camel') rectangle(d, -1.35, low, -0.94, e.top, '#91928c');
    if (id === 'spad13') {
      // Blue next to the hinge.
      for (const [c0, c1, colour] of [
        [0, 1 / 3, '#3a5f94'],
        [1 / 3, 2 / 3, WHITE],
        [2 / 3, 1, '#a3392f'],
      ] as const)
        rudder(d, { fin, finBase, hinge }, c0, c1, colour);
      // A number of its own and a white band with a red edge.
      d.text('7', [1.72, 0.02], 0.46, WHITE);
      rectangle(d, 2.35, low, 2.6, e.top, WHITE);
      rectangle(d, 2.6, low, 2.68, e.top, '#a3392f');
      d.streak([-0.6, 0.2], [1.9, 0.12], 0.14, '32,25,22', 0.55);
      ribs(d, tailplane, 0.18);
      return;
    }
    if (id === 'dr1') {
      rectangle(d, 2.68, low, tail, e.top, RED);
      bars(d, [1.53, 0.02], 0.67, 0.63);
      bars(d, [3.78, 0.59], 0.39, 0.49);
    } else if (id === 'fokker7') {
      rectangle(d, 2.75, low, tail, e.top, WHITE);
      // Bare metal around the engine.
      rectangle(d, e.front, low, -0.95, e.top, '#8d918b');
      bars(d, [1.85, 0.0], 0.7, 0.64);
      bars(d, [4.36, 0.62], 0.42, 0.62);
    } else if (id === 'albatros5a') {
      d.fill(
        [
          [3.46, 0.3],
          [tail, 0.27],
          [tail, e.top],
          [3.46, e.top],
        ],
        GREEN,
      );
      d.fill(
        [
          [4.33, -0.11],
          [tail, -0.11],
          [tail, 1.12],
          [4.23, 1.12],
        ],
        WHITE,
      );
      bars(d, [2.03, 0.06], 0.77, 0.66);
      bars(d, [4.44, 0.61], 0.34, 0.57);
    } else if (id === 'dfw5') {
      d.fill(
        [
          [-1.1, low],
          [0.9, low],
          [1.9, e.top],
          [-0.2, e.top],
        ],
        MAUVE,
      );
      d.fill(
        [
          [4.3, 0],
          [tail, 0],
          [tail, e.top],
          [4.3, e.top],
        ],
        WHITE,
      );
      bars(d, [2.75, 0.03], 0.62, 0.55);
      bars(d, [4.98, 0.78], 0.36, 0.56);
    } else {
      roundel(d, ROUNDELS[id], id === 're8' ? 0.29 : 0.34);
      // The blue band is next to the hinge, the red one next to the trailing edge.
      for (const [c0, c1, colour] of [
        [0, 1 / 3, NAVY],
        [1 / 3, 2 / 3, WHITE],
        [2 / 3, 1, RED],
      ] as const)
        rudder(d, { fin, finBase, hinge }, c0, c1, colour);
    }
    // A trace of oil behind the cowling, and of exhaust farther up on the inline types.
    d.streak([-0.95, id === 'se5a' ? 0.23 : -0.19], [1.63, -0.14], 0.17, '38,29,25', 0.52);
    for (const z of id === 'albatros5a' ? [-1.6] : [-1.05, -0.48, 0.94])
      d.seam(
        [
          [z, -0.46],
          [z, 0.44],
        ],
        0.52,
      );
  };
}

export function paintDeck(id: AircraftId, index: number): { extent: Extent; painter: Painter } {
  const type = id as Type;
  const { wings, hinge, aileron } = SHAPES[id];
  const { plan, ailerons } = wings![index]!;
  const topDeck = index === wings!.length - 1;
  // From the side a wing has one colour: no room is needed for a view of the whole hull.
  const extent = { ...extents[type], front: -1.2, length: 2.8, height: 1.4 };
  const x = extent.width / 2;
  return {
    extent,
    painter: (view, d) => {
      const above = view === 'above';
      const below = view === 'below';
      const colour = below ? belly(type) : topColour(type);
      if (!above && !below) {
        rectangle(
          d,
          extent.front,
          extent.top - extent.height,
          extent.front + extent.length,
          extent.top,
          colour,
        );
        return;
      }
      rectangle(d, -x, -1.2, x, 1.6, colour);
      if (above && type === 'dr1') streaked(d, [-x, -1.2], 2 * x, 2.8, 0.59);
      if (above && type === 'spad13') camouflage(d, [-x, -1.2], [x, 1.6], french);
      if (type === 'fokker7') lozenges(d, [-x, -1.2], [x, 1.6], above ? PRINT_DARK : PRINT_LIGHT);
      if (above && (type === 'albatros5a' || type === 'dfw5')) patches(d, -x, x, -1.2, 1.6);
      if ((above && topDeck) || (below && index === 0)) {
        const w = guide(plan);
        for (const s of [1, -1]) {
          const t = type === 'dr1' ? 0.73 : 0.76;
          const at = w.on(s, t, 0.49);
          if (british(type)) roundel(d, at, plan.chord(t) * 0.4);
          else if (type === 'spad13') cocarde(d, at, plan.chord(t) * 0.42);
          else bars(d, at, plan.chord(t) * 0.89);
        }
      }
      ribs(d, plan, type === 'dr1' ? 0.17 : 0.21);
      if (ailerons) {
        const w = guide(plan);
        for (const s of [1, -1]) d.seam(w.along(s, aileron.from, aileron.to, hinge.aileron), 0.46);
      }
    },
  };
}

export const CAMEL_PAINT = { extent: extents.camel, painter: fuselage('camel', SHAPES.camel) };
export const SE5A_PAINT = { extent: extents.se5a, painter: fuselage('se5a', SHAPES.se5a) };
export const DR1_PAINT = { extent: extents.dr1, painter: fuselage('dr1', SHAPES.dr1) };
export const RE8_PAINT = { extent: extents.re8, painter: fuselage('re8', SHAPES.re8) };
export const DFW5_PAINT = { extent: extents.dfw5, painter: fuselage('dfw5', SHAPES.dfw5) };
export const SPAD_PAINT = { extent: extents.spad13, painter: fuselage('spad13', SHAPES.spad13) };
export const FOKKER7_PAINT = {
  extent: extents.fokker7,
  painter: fuselage('fokker7', SHAPES.fokker7),
};
export const ALBATROS_PAINT = {
  extent: extents.albatros5a,
  painter: fuselage('albatros5a', SHAPES.albatros5a),
};
