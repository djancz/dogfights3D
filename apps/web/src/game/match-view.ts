import { AIRCRAFT, type Year } from '@df3d/aircraft';
import { hasSides, type MatchSetup, type ModeId } from '@df3d/match';
import type { SeatView } from '@df3d/net';
import { condition, TEAM, type Plane } from '@df3d/sim';
import { t } from '../i18n.ts';
import type { Online } from './session.ts';

export interface TableRow {
  id: number;
  name: string;
  /** Shorter name of the aircraft. */
  aircraft: string;
  victories: number;
  /** Things on the ground and at sea; null where nobody is after them. */
  targets: number | null;
  losses: number;
  mine: boolean;
  friend: boolean;
  bot: boolean;
  flying: boolean;
}

/** What the display shows of a battle against others. */
export interface MatchHud {
  /** The own team first; empty when everybody fights for himself. */
  teams: { name: string; left: number; friend: boolean }[];
  /** Place of the player when everybody fights for himself. */
  rank: string | null;
  clock: string;
  note: string | null;
  /** The table, while it is asked for and at the end. */
  table: TableRow[] | null;
  /** The headline at the end. */
  result: string | null;
  /** There and back (ms). */
  delay: number;
}

/** Who fought on each side in a year. The Royal Air Force was three weeks old in April 1918. */
export function teamName(team: number, year: Year, mode?: ModeId): string {
  const allies = team === TEAM.allies;
  if (mode === 'carriers' && allies) return t('US Navy');
  if (year === 1942) return allies ? t('Marine Corps') : t('Japanese Navy');
  if (year === 1952) return allies ? t('US Air Force') : t('Regiments of the MiGs');
  if (year === 1961) return allies ? t('US Air Force') : t('Soviet Air Force');
  if (year === 1989) return allies ? 'NATO' : t('Warsaw Pact');
  if (year === 2020) return allies ? t('Blue') : t('Red');
  if (allies) return t('RAF');
  return year === 1918 ? t('German Air Service') : t('Luftwaffe');
}

export const clockOf = (seconds: number): string => {
  const s = Math.max(0, Math.ceil(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

export const nameOf = (s: SeatView): string => s.player ?? t('Bot {id}', { id: s.id });

/** There is something to attack besides aircraft. */
const hasTargets = ({ mode }: MatchSetup): boolean => mode !== 'team' && mode !== 'free';

/** Best first; teams stay together, the own one on top. */
export function rowsOf(o: Pick<Online, 'table' | 'seatId' | 'setup'>): TableRow[] {
  const seats = o.table?.seats ?? [];
  const own = seats.find((s) => s.id === o.seatId)?.team ?? 0;
  const solo = o.setup.mode === 'free';
  const targets = hasTargets(o.setup);
  const score = (s: SeatView): number => s.victories + (targets ? s.destroyed : 0);
  return seats
    .filter((s) => s.player !== null || o.setup.bots !== null)
    .sort(
      (a, b) =>
        (solo ? 0 : Number(b.team === own) - Number(a.team === own)) ||
        score(b) - score(a) ||
        a.losses - b.losses,
    )
    .map((s) => ({
      id: s.id,
      name: nameOf(s),
      aircraft: AIRCRAFT[s.type].shortName,
      victories: s.victories,
      targets: targets ? s.destroyed : null,
      losses: s.losses,
      mine: s.id === o.seatId,
      friend: s.team === own,
      bot: s.player === null || s.away,
      flying: s.flying,
    }));
}

/** How a battle ended, in one sentence; null = it goes on. */
export function resultOfMatch(o: Pick<Online, 'table' | 'setup'>): string | null {
  const end = o.table?.end;
  if (!end) return null;
  if (o.setup.mode === 'mission')
    return end.team === 0 ? t('The mission has failed') : t('Mission accomplished');
  if (end.team === 0) return t('Nobody has won');
  if (o.setup.mode !== 'free')
    return t('{team} has won', { team: teamName(end.team, o.setup.year, o.setup.mode) });
  const best = o.table!.seats.find((s) => s.team === end.team)!;
  return t('{name} has won', { name: nameOf(best) });
}

/** An aircraft its pilot had better take home, or one that needs new bombs. */
export const worn = (p: Plane): boolean =>
  condition(p) < 0.7 || p.rounds.every((r) => r === 0) || (p.load > 0 && p.bombs === 0);

export function matchHud(
  o: Online,
  now: number,
  own: Plane | undefined,
  asked: boolean,
  open: boolean,
  touch = false,
): MatchHud {
  const { table, seat, setup } = o;
  const rows = rowsOf(o);
  const result = resultOfMatch(o);
  const crew = setup.mode === 'mission';
  const over = result !== null || (table?.story?.outcome ?? null) !== null;
  let note: string | null = null;
  if (o.lost) note = t('The connection is lost. On the way back…');
  else if (seat && !seat.flying && !over) {
    const wait = Math.ceil(seat.back - now);
    // Without keys the question that comes up in a moment has a button.
    if (!asked && touch) note = null;
    else if (!asked)
      note = crew
        ? t('Press R to take over the next aircraft of the flight')
        : t('Press R to fly again at once');
    else if (wait > 0) note = t('Back in the air in {n} s', { n: wait });
    else note = t('Waiting for an aircraft');
  } else if (seat?.away) note = t('A bot flies for you: you get the controls back at once');
  else if (!crew && own && o.mayGoHome && worn(own))
    note = t('Nobody is near: press {key} to fly home and save the aircraft', {
      key: touch ? t('the flag') : 'Enter',
    });
  const teams =
    hasSides(setup) && table
      ? table.stock
          .map(([team, left]) => ({
            name: teamName(team, setup.year, setup.mode),
            left,
            friend: team === seat?.team,
          }))
          .sort((a, b) => Number(b.friend) - Number(a.friend))
      : [];
  return {
    teams,
    rank:
      setup.mode === 'free' && seat
        ? t('Place {place} of {all}, {n} of {target} victories', {
            place: rows.findIndex((r) => r.mine) + 1,
            all: rows.length,
            n: seat.victories,
            target: setup.target,
          })
        : null,
    clock: table ? clockOf(table.left - Math.max(0, now - table.time)) : '',
    note,
    table: open || result ? rows : null,
    result,
    delay: Math.round(o.delay),
  };
}
