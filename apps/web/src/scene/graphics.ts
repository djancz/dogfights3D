import type { CloudQuality } from './clouds/volume.ts';

export const QUALITY_IDS = ['phone', 'low', 'medium', 'high', 'ultra'] as const;
export type QualityId = (typeof QUALITY_IDS)[number];

/** What a level of quality costs. Nothing here changes who can see whom. */
export interface Quality {
  id: QualityId;
  /** Most pixels drawn for each point of the page. */
  pixelRatio: number;
  samples: number;
  glare: boolean;
  fxaa: boolean;
  shadowMap: number;
  /** Width of the drawings of a livery in pixels. */
  sheet: number;
  clouds: CloudQuality;
  /** Trees and houses around the camera. */
  scatter: { distance: number; density: number };
  /** How finely a mushroom cloud is divided: around, and along its outline. */
  mushroom: readonly [number, number];
}

export const QUALITIES: Record<QualityId, Quality> = {
  /** Small and dense displays: `low` with half as many pixels again in each direction. */
  phone: {
    id: 'phone',
    pixelRatio: 1.5,
    samples: 0,
    glare: false,
    fxaa: true,
    shadowMap: 512,
    sheet: 1024,
    clouds: { scale: 0.25, steps: 26, lightSteps: 2, detail: false },
    scatter: { distance: 1600, density: 0.35 },
    mushroom: [72, 84],
  },
  low: {
    id: 'low',
    pixelRatio: 1,
    samples: 0,
    glare: false,
    fxaa: true,
    shadowMap: 512,
    sheet: 1024,
    clouds: { scale: 0.25, steps: 26, lightSteps: 2, detail: false },
    scatter: { distance: 1600, density: 0.35 },
    mushroom: [72, 84],
  },
  medium: {
    id: 'medium',
    pixelRatio: 1,
    samples: 0,
    glare: true,
    fxaa: true,
    shadowMap: 1024,
    sheet: 2048,
    clouds: { scale: 0.34, steps: 40, lightSteps: 3, detail: true },
    scatter: { distance: 2800, density: 0.7 },
    mushroom: [112, 128],
  },
  high: {
    id: 'high',
    pixelRatio: 1.5,
    samples: 4,
    glare: true,
    fxaa: false,
    shadowMap: 2048,
    sheet: 2048,
    clouds: { scale: 0.5, steps: 60, lightSteps: 4, detail: true },
    scatter: { distance: 4200, density: 1 },
    mushroom: [160, 176],
  },
  ultra: {
    id: 'ultra',
    pixelRatio: 2,
    samples: 4,
    glare: true,
    fxaa: false,
    shadowMap: 4096,
    sheet: 4096,
    clouds: { scale: 0.6, steps: 96, lightSteps: 5, detail: true },
    scatter: { distance: 6000, density: 1.4 },
    mushroom: [224, 240],
  },
};
