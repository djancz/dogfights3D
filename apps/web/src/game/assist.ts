import { clamp, dot, normalize, rotate, sub, vec, type Vec3 } from '@df3d/shared';
import { Copilot, type PilotCommand, type Plane } from '@df3d/sim';
import { sightPoint, type Mark } from '../hud/targets.ts';
import type { PilotInput } from '../input/pilot.ts';
import type { AimFrame } from './aim-frame.ts';
import { AimHelp, type HelpLevel } from './aim-help.ts';
import type { PlaneView, Session } from './session.ts';
import type { Settings } from './settings.ts';

/** From closer than this (m, for the guns of 1940) shooting by itself is worth the rounds. */
const SHOOTS = 400;
/** What still counts as a good aim (rad), and half the size (m) of what is aimed at. */
const STEADY = 0.007;
const SIZE = 3.5;

/** The help a player gets: an aim that stays with its target, and somebody who lands for him. */
export class Assist {
  private readonly help = new AimHelp();
  private readonly copilot = new Copilot();

  /** Lands or takes off at the moment. */
  get flies(): 'home' | 'leave' | null {
    return this.copilot.busy;
  }

  /** What the button would do now. */
  offers(session: Session, p: Plane): 'home' | 'leave' | null {
    return this.copilot.offers(p, session.ground, session.time);
  }

  /** Hands the controls over, or takes them back. True when the copilot has them now. */
  toggle(session: Session, p: Plane): boolean {
    if (!this.flies) return this.copilot.take(p, session.ground, session.time);
    this.copilot.release();
    return false;
  }

  /** A new flight begins. */
  clear(): void {
    this.help.clear();
    this.copilot.release();
  }

  /** The copilot writes the command, if he has the controls. False when he gives them back. */
  steer(session: Session, p: Plane, c: PilotCommand): boolean {
    if (!this.flies) return true;
    const { ground, things, time } = session;
    const planes = session.views().map((v) => v.plane);
    if (this.copilot.step(p, c, { ground, things, planes, now: time })) return true;
    c.effort = 1;
    return false;
  }

  /** Keeps the aim of a finger at the target, and pulls the trigger if the player wants that. */
  aim(
    session: Session,
    own: PlaneView,
    target: Mark | null,
    aim: AimFrame,
    input: PilotInput,
    s: Settings,
    dt: number,
  ): void {
    const at = target && sightPoint(own.plane, target);
    const to = at && normalize(vec(), sub(vec(), at, own.position));
    // A stick has no aim that could stay anywhere.
    const level = input.scheme === 'mouse' ? levelFor(s.touchHelp, session.online !== null) : 'off';
    const { drag, held } = input;
    input.slow = this.help.update(aim, level, target?.plane.id ?? 0, to, held, drag, dt);
    input.trigger = s.autoFire && to !== null && hits(session, own, target!, to);
  }
}

/** Against people a thumb gets as much help as it needs to be the equal of a mouse, and no more. */
export const levelFor = (chosen: HelpLevel, online: boolean): HelpLevel =>
  online && chosen === 'strong' ? 'light' : chosen;

/** The bullets would meet the target now, and nobody of the own team. */
function hits(session: Session, own: PlaneView, target: Mark, to: Vec3): boolean {
  const { distance } = target;
  if (distance > SHOOTS) return false;
  const nose = rotate(vec(), own.attitude, vec(0, 0, -1));
  if (off(nose, to) > STEADY + SIZE / distance) return false;
  return !session.views().some(({ plane, position }) => {
    if (plane === own.plane || plane.team !== own.plane.team || plane.status !== 'flying')
      return false;
    const line = sub(vec(), position, own.position);
    const away = Math.hypot(line.x, line.y, line.z);
    return away < distance + 200 && off(nose, normalize(line, line)) < 0.02 + 12 / away;
  });
}

const off = (a: Vec3, b: Vec3): number => Math.acos(clamp(dot(a, b), -1, 1));
