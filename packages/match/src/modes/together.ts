import { missionById, MissionRun } from '@df3d/campaign';
import { homeField, TEAM, type Entry, type Plane } from '@df3d/sim';
import type { Match, MatchEnd, Mode, Seat } from '../match.ts';
import type { MatchSetup } from '../setup.ts';

/** After a mission is won everybody may still fly home, but not for ever (s). */
const WAY_HOME = 420;

/**
 * One flight of a mission together: players sit where otherwise bots would. Whoever is shot down
 * takes over the next aircraft of the flight that a bot flies.
 */
export class Together implements Mode {
  readonly pause = 4;
  /** The mission counts who is gone, so nobody is forgotten. */
  readonly keeps = true;
  private readonly run: MissionRun;
  /** Everybody who is there at the beginning, the own flight first. */
  private entries: Entry[] = [];

  constructor({ mission, level, start }: MatchSetup, seed: number) {
    this.run = new MissionRun(missionById(mission)!, { level, start, seed, crew: true });
  }

  private get team(): number {
    return TEAM[this.run.side];
  }

  seats: Mode['seats'] = () =>
    Array.from({ length: this.run.size }, () => ({
      team: this.team,
      type: this.run.mission.own.type,
    }));

  /** Nobody comes back, so there is nothing to count. */
  stock = (): null => null;

  things: Mode['things'] = (ground) => {
    const { entries, things } = this.run.setup(ground);
    this.entries = entries;
    return things;
  };

  entry(_: Match, seat: Seat): Partial<Entry> {
    const usual = this.entries[seat.id - 1]!;
    const { own } = this.run.mission;
    return seat.player === null
      ? { ...usual, group: 'wing', bombs: own.wing?.bombs ?? false }
      : { ...usual, group: 'player', bombs: own.bombs ?? false };
  }

  begin(m: Match): void {
    for (const e of this.entries.slice(this.run.size)) m.world.enter(e);
  }

  place: Mode['place'] = (_, seat) => {
    const { position, heading } = this.entries[seat.id - 1]!;
    return { position, heading };
  };

  route: Mode['route'] = () => [{ ...this.run.mission.own.at }];

  mayStart = (): boolean => false;

  manned(m: Match, seat: Seat, p: Plane): void {
    p.group = seat.player === null ? 'wing' : 'player';
    this.run.brief(m.world, p);
  }

  watch(m: Match): void {
    this.run.watch(m.world);
  }

  left = (m: Match): number => this.run.left(m.time);

  /** The way home may be left out, but nothing else. */
  mayLeave = (): boolean => this.run.outcome === 'won';

  decide(m: Match): MatchEnd | null {
    const { outcome, failure, decided } = this.run;
    if (outcome === null) return null;
    if (outcome === 'lost')
      return { team: 0, why: failure === 'late' ? 'time' : failure === 'down' ? 'stock' : 'goals' };
    const onWay = m.seats.some((s) => {
      const p = m.planeOf(s);
      if (s.player === null || s.away || !s.flying || !p) return false;
      return p.still < 1.5 || homeField(p, m.world.ground) === null;
    });
    return onWay && m.time < decided + WAY_HOME ? null : { team: this.team, why: 'goals' };
  }

  story: NonNullable<Mode['story']> = (m) => this.run.story(m.world.ground);
}
