import { AIRCRAFT } from '@df3d/aircraft';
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

export const teamName = (team: number): string =>
  team === TEAM.allies ? t('RAF') : t('Luftwaffe');

export const clockOf = (seconds: number): string => {
  const s = Math.max(0, Math.ceil(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

export const nameOf = (s: SeatView): string => s.player ?? t('Bot {id}', { id: s.id });

/** Best first; teams stay together, the own one on top. */
export function rowsOf(o: Pick<Online, 'table' | 'seatId' | 'setup'>): TableRow[] {
  const seats = o.table?.seats ?? [];
  const own = seats.find((s) => s.id === o.seatId)?.team ?? 0;
  const solo = o.setup.mode === 'free';
  return seats
    .filter((s) => s.player !== null || o.setup.bots !== null)
    .sort(
      (a, b) =>
        (solo ? 0 : Number(b.team === own) - Number(a.team === own)) ||
        b.victories - a.victories ||
        a.losses - b.losses,
    )
    .map((s) => ({
      id: s.id,
      name: nameOf(s),
      aircraft: AIRCRAFT[s.type].shortName,
      victories: s.victories,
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
  if (end.team === 0) return t('Nobody has won');
  if (o.setup.mode !== 'free') return t('{team} has won', { team: teamName(end.team) });
  const best = o.table!.seats.find((s) => s.team === end.team)!;
  return t('{name} has won', { name: nameOf(best) });
}

/** An aircraft its pilot had better take home. */
const worn = (p: Plane): boolean => condition(p) < 0.7 || p.rounds.every((r) => r === 0);

export function matchHud(
  o: Online,
  now: number,
  own: Plane | undefined,
  asked: boolean,
  open: boolean,
): MatchHud {
  const { table, seat, setup } = o;
  const rows = rowsOf(o);
  const result = resultOfMatch(o);
  let note: string | null = null;
  if (seat && !seat.flying && !result) {
    const wait = Math.ceil(seat.back - now);
    if (!asked) note = t('Press R to fly again at once');
    else if (wait > 0) note = t('Back in the air in {n} s', { n: wait });
    else note = t('Waiting for an aircraft');
  } else if (seat?.away) note = t('A bot flies for you: you get the controls back at once');
  else if (own && o.mayGoHome && worn(own))
    note = t('Nobody is near: press Enter to fly home and save the aircraft');
  const teams =
    setup.mode === 'free'
      ? []
      : (table?.stock ?? [])
          .map(([team, left]) => ({ name: teamName(team), left, friend: team === seat?.team }))
          .sort((a, b) => Number(b.friend) - Number(a.friend));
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
