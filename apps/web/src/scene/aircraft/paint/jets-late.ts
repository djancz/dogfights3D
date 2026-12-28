import { SHAPES } from '../shapes.ts';
import { edged, jetCoat, quietStar, sectors } from './jet-coat.ts';
import { guide, zigzag } from './marks.ts';
import type { Drawing, View } from './sheet.ts';

const wave = (a: number, b: number): number =>
  Math.sin(a * 0.75 + 1.3 * Math.sin(b * 0.5 + 0.6)) + 0.7 * Math.sin(b * 0.62 - a * 0.35);

const eagle = guide(SHAPES.f15c.wing);
const MARK = '#5b646a';
/** Two greys in large soft fields. */
const ghost = (a: number, b: number): string => (wave(a, b) > 0.35 ? '#78838a' : '#929ca1');
export const F15_PAINT = jetCoat({
  id: 'f15c',
  seed: 36,
  half: 7,
  front: -11.6,
  back: 9,
  top: 3.8,
  upper: ghost,
  lower: () => '#98a2a7',
  side: (z, y) => ghost(y * 0.8 + 0.4, z),
  radome: { to: -9.25, colours: ['#868f94', '#8d969b'] },
  frames: [-9.25, -8.4, -7.7, -4.6, -3.7, -2.5, -1.2, 0.3, 1.8, 3.2, 4.6, 5.7],
  above: [
    [0.85, 1.4, -2.2, -1.2],
    [0.85, 1.35, 0.6, 1.5],
    [0.3, 1.05, 3.3, 4.4],
    [0.3, 1.05, 4.7, 5.6],
    [1.45, 1.75, 2, 2.7],
  ],
  below: [
    [0.7, 1.5, -1.2, 0],
    [0.35, 1.05, 2.4, 3.6],
    [0.35, 1.05, 3.9, 5.2],
    [0.1, 0.5, -3.2, -2.2],
  ],
  beside: [
    [-0.15, 0.25, -8.3, -7.7],
    [-0.3, 0.1, -5.3, -4.8],
    [-0.6, -0.25, -3.3, -2.4],
    [-0.55, -0.2, 0.9, 1.9],
    [-0.45, -0.12, 3.2, 4.2],
  ],
  metal: { from: 5.75, half: 1.3 },
  engines: [0.68],
  hood: [-7.65, -3.9],
  marks(view: View, d: Drawing) {
    if (view === 'above') quietStar(d, eagle.on(-1, 0.66, 0.5), 0.4, [0, -1], MARK);
    else if (view === 'below') quietStar(d, eagle.on(1, 0.66, 0.5), 0.4, [0, -1], MARK);
    else {
      quietStar(d, [-5.35, -0.32], 0.26, [0, 1], MARK);
      d.text('BT', [5.05, 1.95], 0.62, '#33393d', 0.8);
      d.text('84-012', [5.1, 1.45], 0.2, '#33393d', 0.85);
      if (view === 'right') d.streak([-3.4, 0.45], [-1.2, 0.5], 0.14, '20,19,18', 1);
    }
  },
});

const PLATE = '#abb2b0';
const GREEN = '#3f5447';
export const MIG21_PAINT = jetCoat({
  id: 'mig21bis',
  seed: 21,
  half: 4.2,
  front: -9.4,
  back: 6.4,
  top: 2.4,
  upper: () => PLATE,
  lower: () => '#b3b9b7',
  side: () => PLATE,
  radome: { to: -9, colours: [GREEN, GREEN] },
  frames: [-7.4, -6.7, -5.6, -3.3, -2.4, -1.2, 0, 1.15, 2.2, 3.1, 3.9],
  above: [
    [0.1, 0.32, -2.8, -2.1],
    [0.1, 0.3, -1, -0.3],
    [0.38, 0.6, 0.6, 1.3],
    [0.36, 0.56, 2.4, 3],
  ],
  below: [
    [0.3, 0.58, -4.6, -3.7],
    [0.28, 0.56, 0.9, 1.9],
    [0.25, 0.5, 2.4, 3.3],
    [0.1, 0.4, -6.4, -5.7],
  ],
  beside: [
    [-0.1, 0.25, -5.15, -4.7],
    [-0.4, -0.1, -2.6, -1.9],
    [0.5, 0.8, -2.3, -1.5],
    [-0.35, 0, 1.4, 2.1],
    [0.05, 0.35, 2.4, 2.9],
  ],
  metal: { from: 3.45, half: 0.62 },
  engines: [0],
  hood: [-5.45, -3.3],
  finTip: [0.88, GREEN],
  marks(view, d) {
    if (view === 'above' || view === 'below') {
      // Boundary layer fences cast a dirty line behind them.
      for (const s of [1, -1]) d.streak([s * 2.2, -0.3], [s * 2.2, 1.4], 0.08, '40,38,34', 0.6);
      return;
    }
    edged(d, '45', [-4.35, 0.12], 0.5, '#26509a', '#dfe2dd');
    d.streak([-2.7, -0.66], [-0.6, -0.68], 0.12, '20,19,18', 1);
  },
});

const lion = guide(SHAPES.jas39c.wing);
/** Blue looks ahead, white stands over red. */
const CZECH = ['#1f4a86', '#e4e5e1', '#b3272d'] as const;
export const GRIPEN_PAINT = jetCoat({
  id: 'jas39c',
  seed: 39,
  half: 4.9,
  front: -9,
  back: 6.4,
  top: 2.9,
  upper: () => '#818c93',
  lower: () => '#a0a9ae',
  side: (z, y) => (y > -0.12 + 0.03 * Math.sin(z * 1.4) ? '#818c93' : '#a0a9ae'),
  radome: { to: -6.55, colours: ['#7a858b', '#949da2'] },
  frames: [-6.55, -6.1, -3.1, -2.3, -1.2, 0, 1.2, 2.3, 3.4, 4.3],
  above: [
    [0.15, 0.5, -2.1, -1.4],
    [0.55, 0.85, -0.9, -0.2],
    [0.2, 0.55, 0.3, 1],
    [0.3, 0.62, 2.5, 3.3],
    [0.3, 0.58, 3.6, 4.2],
  ],
  below: [
    [0.15, 0.5, -4.5, -3.6],
    [0.2, 0.6, -2.4, -1.5],
    [0.4, 0.8, 0.2, 1.4],
    [0.15, 0.55, 2, 3.2],
  ],
  beside: [
    [-0.2, 0.15, -5.8, -5.2],
    [-0.4, -0.1, -4.4, -3.9],
    [-0.4, -0.05, -1.7, -0.9],
    [-0.4, -0.1, 0.3, 1.1],
    [-0.3, 0.05, 2.4, 3.3],
  ],
  metal: { from: 4.45, half: 0.6 },
  engines: [0],
  hood: [-5.95, -3.05],
  marks(view, d) {
    if (view === 'above' || view === 'below')
      for (const s of [1, -1])
        sectors(d, lion.on(s, 0.62, 0.5), 0.36, CZECH, [0, -1], view === 'above' ? -1 : 1);
    else {
      sectors(d, [4.05, 1.62], 0.34, CZECH, [-1, 0], -1);
      d.text('9241', [-2.05, -0.12], 0.3, '#2b3034', 0.82);
      if (view === 'left') d.streak([-3, -0.55], [-1.2, -0.5], 0.12, '20,19,18', 0.9);
    }
  },
});

/** Straight borders between dark and pale, so that its outline is hard to read. */
const splinter = (a: number, b: number): string => {
  const v = zigzag(b * 0.17 + 0.1) * 1.7 + 0.55 * zigzag(a * 0.21 + b * 0.06);
  const edge = Math.abs(a) * 0.42 - 1.1;
  if (v > edge + 0.5) return '#4c5862';
  return v > edge - 0.6 ? '#75838d' : '#9fb0ba';
};
export const SU57_PAINT = jetCoat({
  id: 'su57',
  seed: 57,
  half: 7.6,
  front: -12.2,
  back: 9.2,
  top: 2.6,
  upper: splinter,
  lower: () => '#a9bac4',
  side: (z, y) => (y < 0.02 ? '#a9bac4' : splinter(0.9 + y * 1.4, z)),
  radome: { to: -9.4, colours: ['#a8adac', '#b4b9b8'] },
  frames: [-9.4, -8.5, -4.8, -3.8, -2.4, -0.8, 0.9, 2.6, 4.2, 5.6],
  above: [
    [0.95, 1.7, -2.2, -1.1],
    [1, 1.75, 0.3, 1.4],
    [1, 1.75, 2.6, 3.8],
    [1, 1.75, 4.2, 5.4],
    [2, 2.4, -0.6, 0.4],
  ],
  below: [
    [0.05, 0.62, -3.6, 0.6],
    [0.05, 0.62, 0.8, 4.6],
    [1.05, 1.85, 1, 2.4],
    [1.05, 1.85, 3, 4.6],
    [2.15, 2.5, -2.2, 1],
  ],
  beside: [
    [-0.3, 0.05, -8.4, -7.8],
    [0, 0.35, -6.2, -5.6],
    [-0.7, -0.35, -0.7, 0.6],
    [-0.65, -0.3, 1.4, 2.6],
  ],
  metal: { from: 5.95, half: 2 },
  engines: [1.45],
  hood: [-8.25, -4.75],
  marks(view, d) {
    if (view === 'above' || view === 'below') return;
    edged(d, '53', [-1.5, -0.42], 0.5, '#a8382e', '#dfe2dd');
  },
});
