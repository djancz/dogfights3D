import { cloudOf, fireball } from '@df3d/sim';
import { smoothstep } from '@df3d/shared';

/** Everything the picture of a nuclear explosion needs at one moment (m). */
export interface Mushroom {
  /** Middle of the fireball over the sea, its radius, and how bright it glows: 1 = at its brightest. */
  ball: { height: number; radius: number; glow: number };
  /** Top of the cloud and lower side of its cap over the sea, radius of the cap and of the stem. */
  top: number;
  base: number;
  cap: number;
  stem: number;
  /** 0 = there is no cloud yet, 1 = all of it. */
  there: number;
  /** Share of the way from the fire of the first seconds to a cold, white cloud. */
  cold: number;
}

/** Seconds in which the cloud makes about two thirds of its way up; table 2.12 of the handbook. */
const RISES = 125;
const WIDENS = 210;

/** The explosion as it looks after some seconds; the same on every computer. */
export function mushroomAt(kt: number, height: number, ground: number, age: number): Mushroom {
  const final = cloudOf(kt, height);
  const size = fireball(kt);
  const over = ground + height;
  const risen = 1 - Math.exp(-age / RISES);
  const top = over + size + Math.max(final.top - over - size, 0) * risen;
  // It grows to its full size in a moment, and swells to twice of it while it rises.
  const breaks = 0.012 * kt ** 0.45 + 0.02;
  const swell = age < breaks ? (age / breaks) ** 0.4 : 1 + smoothstep(breaks, breaks * 22, age);
  const lives = 4 * kt ** 0.24 + 2;
  const cap = Math.max(final.radius * (1 - Math.exp(-age / WIDENS)), size * swell * 1.05);
  const thick = Math.min(Math.max(cap * 0.75, size * 1.5), (top - ground) * 0.42);
  const ball = top - Math.min(thick * 0.6, size * swell);
  // Small clouds stand on a stem half as wide, those of megatons on a thin one.
  const slim = 0.5 - 0.36 * smoothstep(1, 3.2, Math.log10(Math.max(kt, 0.1)));
  return {
    ball: {
      height: Math.max(ball, over),
      radius: size * swell,
      glow: Math.min(1, age / breaks) * Math.exp(-age / lives),
    },
    top,
    base: top - thick,
    cap,
    stem: cap * slim,
    there: smoothstep(lives * 0.12, lives * 0.9, age),
    cold: smoothstep(lives * 0.6, lives * 5, age),
  };
}
