import { CALLS } from '@df3d/net';
import type { MatchHud, TableRow } from '../game/match-view.ts';
import { t } from '../i18n.ts';
import { CALL_TEXTS } from './calls.ts';
import type { Pen } from './mission.ts';
import { letters } from './room.ts';

const INK = '#f4f0e2';
const FRIEND = '#9fd0ff';
const ENEMY = '#ff7a5c';
const QUIET = 'rgba(244,240,226,0.72)';

/** Aircraft left on both sides with the clock between them, or the place of the player. */
function score({ g, width, text }: Pen, v: MatchHud): void {
  const x = width / 2;
  g.textAlign = 'center';
  g.font = '600 18px system-ui, sans-serif';
  text(v.clock, x, 32, INK);
  if (v.rank) {
    g.font = '500 15px system-ui, sans-serif';
    text(v.rank, x, 54, INK);
  }
  v.teams.forEach((o, i) => {
    const side = i === 0 ? -1 : 1;
    const colour = o.friend ? FRIEND : ENEMY;
    g.textAlign = i === 0 ? 'right' : 'left';
    g.font = '600 24px system-ui, sans-serif';
    text(String(o.left), x + side * 48, 34, colour);
    g.font = '500 14px system-ui, sans-serif';
    text(o.name, x + side * 84, 32, colour);
  });
  g.textAlign = 'left';
}

function table(pen: Pen, rows: readonly TableRow[], v: MatchHud): void {
  const { g, width, height, room, text } = pen;
  const { touch } = room;
  const step = touch ? 17 : 23;
  const wide = Math.min(560, width - 60 - room.left - room.right);
  const x = (width - wide) / 2;
  // Below the rows there is room for the calls and the delay while the battle goes on; on a phone
  // the calls are buttons.
  const tall = (rows.length + 1) * step + (v.result ? 22 : touch ? 34 : 90);
  let y = touch ? 76 : Math.max(96, (height - tall) / 2 - 20);
  g.fillStyle = 'rgba(16,21,27,0.8)';
  g.fillRect(x - 16, y - 24, wide + 32, tall);
  const targets = rows[0]?.targets != null;
  const columns = targets
    ? [x, x + wide * 0.38, x + wide * 0.71, x + wide * 0.86, x + wide]
    : [x, x + wide * 0.46, x + wide * 0.8, x + wide];
  const row = (cells: readonly string[], colour: string): void => {
    cells.forEach((c, i) => {
      g.textAlign = i < 2 ? 'left' : 'right';
      text(c, columns[i]!, y, colour);
    });
    y += step;
  };
  g.font = letters(room, 13);
  const count = targets ? [t('Targets')] : [];
  row([t('Pilot'), t('Aircraft|table'), t('Victories'), ...count, t('Losses')], QUIET);
  for (const r of rows) {
    g.font = letters(room, 15, r.mine ? 700 : 500);
    g.globalAlpha = r.flying || v.result ? 1 : 0.6;
    row(
      [r.name, r.aircraft, ...[r.victories, ...(targets ? [r.targets] : []), r.losses].map(String)],
      r.mine ? INK : r.friend ? FRIEND : ENEMY,
    );
  }
  g.globalAlpha = 1;
  g.textAlign = 'center';
  g.font = '500 13px system-ui, sans-serif';
  y += 10;
  if (!v.result) {
    if (!touch) calls(pen, y);
    text(t('Delay {ms} ms', { ms: v.delay }), width / 2, y + (touch ? 0 : 40), QUIET);
  }
  g.textAlign = 'left';
}

/** Two lines of calls, with the keys that say them. */
function calls({ g, width, text }: Pen, y: number): void {
  g.textAlign = 'center';
  const all = CALLS.map((c, i) => `${i + 1} ${t(CALL_TEXTS[c])}`);
  text(all.slice(0, 4).join('     '), width / 2, y, INK);
  text(all.slice(4).join('     '), width / 2, y + 20, INK);
}

/** The display of an online battle. */
export function drawMatch(pen: Pen, v: MatchHud): void {
  const { g, width, height, text } = pen;
  score(pen, v);
  if (v.result) {
    g.textAlign = 'center';
    g.font = '600 26px system-ui, sans-serif';
    text(v.result, width / 2, 76, INK);
  } else if (v.note) {
    g.textAlign = 'center';
    g.font = '600 16px system-ui, sans-serif';
    text(v.note, width / 2, Math.min(100, height * 0.2), FRIEND);
  }
  g.textAlign = 'left';
  if (v.table) table(pen, v.table, v);
}
