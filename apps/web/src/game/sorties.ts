import type { Online, PlaneView, Session } from './session.ts';

/** Time to look at the end of a flight before the choice for the next one comes up (s). */
const LAST_LOOK = 3.5;
/** With a menu open for so long nobody is thought to fly, and a bot is let in (s). */
const HANDS_OFF = 4;
/** Whoever does not choose for so long lets a bot fly for him (s). */
const UNDECIDED = 25;

/** Follows a player through a battle on a server: in the air, shot down, waiting, back again. */
export class Sorties {
  /** The player wants to fly again as soon as he may. */
  asked = false;
  /** Which of the flights this is: a page that hangs never sees that a bot flew in between. */
  private taken = 0;
  private down = 0;
  private idle = 0;
  private guest = 0;

  reset(): void {
    this.asked = false;
    this.taken = this.down = this.idle = this.guest = 0;
  }

  /**
   * One picture further; `phase` is what the player is doing. Says what has just happened: `up` = he
   * has the controls of an aircraft, `down` = it is time to choose the next one.
   */
  advance(o: Online, phase: 'flying' | 'paused' | 'waiting', dt: number): 'up' | 'down' | null {
    this.idle = phase === 'flying' ? 0 : this.idle + dt;
    o.silent = this.idle > (phase === 'paused' ? HANDS_OFF : UNDECIDED);
    if (o.flying) {
      const up = o.taken !== this.taken;
      this.taken = o.taken;
      this.asked = false;
      this.down = 0;
      return up ? 'up' : null;
    }
    if (!o.seat || o.seat.flying) return null;
    this.down += dt;
    // Nothing is left to choose once it is over, or once the mission is.
    const over = o.table?.end || o.table?.story?.outcome;
    // Whoever has a menu open is told as well that nothing flies straight on any more.
    return phase !== 'waiting' && !this.asked && this.down > LAST_LOOK && !over ? 'down' : null;
  }

  /** The aircraft in the middle of the picture: the own one, and after its end that of a friend. */
  watched(session: Session, own: PlaneView | undefined): PlaneView | undefined {
    if (own && (own.plane.status === 'flying' || this.down < LAST_LOOK)) return own;
    const views = session.views();
    const flying = views.filter((v) => v.plane.status === 'flying');
    const same = flying.find((v) => v.plane.id === this.guest);
    if (same) return same;
    const team = session.online?.seat?.team;
    const friends = flying.filter((v) => v.plane.team === team);
    const next =
      friends.find((v) => v.plane.pilot === 'player') ?? friends[0] ?? flying[0] ?? own ?? views[0];
    this.guest = next?.plane.id ?? 0;
    return next;
  }
}
