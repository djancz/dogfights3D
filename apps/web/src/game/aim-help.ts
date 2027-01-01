import { clamp, dot, smoothstep, unrotate, vec, type Vec3 } from '@df3d/shared';
import type { AimFrame } from './aim-frame.ts';

/** How much the aim is helped along under a finger. */
export const HELP_LEVELS = ['off', 'light', 'strong'] as const;
export type HelpLevel = (typeof HELP_LEVELS)[number];

interface Help {
  /** Share of the motion of the point to shoot at that the aim goes along with. */
  carries: number;
  /** How fast (1/s) the aim closes in on that point while a finger holds the controls. */
  pulls: number;
  /** Share of the way of a finger that is left right at that point. */
  slowest: number;
  /** The aim holds on to the target up to this angle (rad), and lets go of it at the second one. */
  holds: readonly [number, number];
}

/** Found with `virtual-player.ts`: with `light` a thumb shoots down as many as a mouse. */
const HELP: Readonly<Record<Exclude<HelpLevel, 'off'>, Help>> = {
  light: { carries: 0.8, pulls: 0.8, slowest: 0.45, holds: [0.16, 0.36] },
  strong: { carries: 1, pulls: 1.6, slowest: 0.45, holds: [0.16, 0.36] },
};
/** Within this angle (rad) of the point a finger is slowed down. */
const SLOW = [0.02, 0.1] as const;
/** A jump of the point (rad) is another point, not a motion. */
const JUMP = 0.12;

const between = (a: Vec3, b: Vec3): number => Math.acos(clamp(dot(a, b), -1, 1));

/**
 * Keeps the aim of a finger at a target that flies away under it. It moves only the aim: the
 * aircraft has to follow, and the bullets fly where its nose points.
 */
export class AimHelp {
  private last: Vec3 | null = null;
  private target = 0;

  /**
   * Moves the aim for a picture of `dt` seconds. `to` is the direction of the point to shoot at, null
   * without one, and `drag` the way of the finger since the last picture. Returns how much of the next
   * way of a finger shall count.
   */
  update(
    aim: AimFrame,
    level: HelpLevel,
    target: number,
    to: Vec3 | null,
    held: boolean,
    drag: { x: number; y: number },
    dt: number,
  ): number {
    const before = target === this.target ? this.last : null;
    this.target = target;
    this.last = to && { ...to };
    if (level === 'off' || !to) return 1;
    const help = HELP[level];
    const away = between(to, aim.direction());
    const near = 1 - smoothstep(help.holds[0], help.holds[1], away);
    if (near > 0 && before && between(before, to) < JUMP) {
      const a = seen(aim, before);
      const b = seen(aim, to);
      aim.turn((b.right - a.right) * near * help.carries, (b.up - a.up) * near * help.carries);
    }
    const { right, up } = seen(aim, to);
    // Whoever drags the aim away means it.
    const leaves = drag.x * right - drag.y * up < 0;
    if (near > 0 && held && !leaves) {
      const k = near * (1 - Math.exp(-help.pulls * dt));
      aim.turn(right * k, up * k);
    }
    return help.slowest + (1 - help.slowest) * smoothstep(SLOW[0], SLOW[1], away);
  }

  /** Forgets the target. */
  clear(): void {
    this.last = null;
  }
}

/** Angles (rad) of a direction beside and above the aim. */
function seen(aim: AimFrame, d: Vec3): { right: number; up: number } {
  const v = unrotate(vec(), aim.attitude, d);
  return { right: Math.atan2(v.x, -v.z), up: Math.atan2(v.y, Math.hypot(v.x, v.z)) };
}
