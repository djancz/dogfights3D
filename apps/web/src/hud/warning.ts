import { harmless, type Warning } from '@df3d/sim';
import { fx, t } from '../i18n.ts';
import { wrap, type Pen } from './mission.ts';
import { letters } from './room.ts';

const INK = '#f4f0e2';
const GOOD = '#9fe0a8';
const WARN = '#ffd27a';
const DANGER = '#ff5a3c';

/** Width (px) that the instruments and the buttons take on each side of a phone. */
const BESIDE = 215;

/** Kilometres as a pilot reads them: tenths matter only close by. */
const km = (m: number): string => fx(m / 1000, m < 20_000 ? 1 : 0);

/**
 * Countdown of a nuclear bomb, then of its wave; and a line that shows how far the aircraft is, where
 * the wave will catch up with it, and from where on that does no harm.
 */
export function drawWarning(pen: Pen, w: Warning): void {
  const { g, width, height, room, text } = pen;
  const x = width / 2;
  // Below the goals of a mission; on a phone between the instruments and the buttons.
  const y = room.touch ? room.top + 26 : Math.max(height * 0.22, 128);
  const saved = w.caught >= w.safe;
  g.textAlign = 'center';
  g.font = letters(room, 21, 700);
  text(
    w.burst > 0
      ? t('Explosion in {s} s', { s: Math.ceil(w.burst) })
      : t('Shock wave in {s} s', { s: Math.max(0, Math.ceil(w.wave)) }),
    x,
    y,
    w.burst > 0 ? WARN : saved ? INK : DANGER,
  );
  const half = Math.min(room.touch ? 110 : 170, width * 0.22);
  const reach = Math.max(w.caught, w.safe, w.away) * 1.08;
  const at = (m: number): number => x - half + (2 * half * m) / reach;
  const bar = y + 13;
  g.lineCap = 'butt';
  g.lineWidth = 7;
  g.strokeStyle = 'rgba(12,16,20,0.6)';
  g.beginPath();
  g.moveTo(x - half - 1.5, bar);
  g.lineTo(x + half + 1.5, bar);
  g.stroke();
  g.lineWidth = 4;
  for (const [from, to, colour] of [
    [0, w.safe, DANGER],
    [w.safe, reach, GOOD],
  ] as const) {
    g.strokeStyle = colour;
    g.beginPath();
    g.moveTo(at(from), bar);
    g.lineTo(at(to), bar);
    g.stroke();
  }
  // Here one is, and there the wave will be felt.
  g.fillStyle = INK;
  g.strokeStyle = 'rgba(12,16,20,0.8)';
  g.lineWidth = 1.5;
  g.beginPath();
  g.arc(at(w.away), bar, 5.5, 0, Math.PI * 2);
  g.fill();
  g.stroke();
  g.fillStyle = saved ? GOOD : DANGER;
  g.beginPath();
  g.moveTo(at(w.caught), bar + 4);
  g.lineTo(at(w.caught) - 6, bar + 14);
  g.lineTo(at(w.caught) + 6, bar + 14);
  g.closePath();
  g.fill();
  g.stroke();
  g.font = letters(room, 14, 600);
  const burnt = w.flash < w.cool;
  const words = burnt
    ? t('You will be {c} km away when it goes off: its heat burns you up to {s} km', {
        c: km(w.flash),
        s: km(w.cool),
      })
    : saved
      ? t('{a} km away · the wave comes at {c} km, harmless from {s} km', {
          a: km(w.away),
          c: km(w.caught),
          s: km(w.safe),
        })
      : t('{a} km away · the wave comes at {c} km: get beyond {s} km', {
          a: km(w.away),
          c: km(w.caught),
          s: km(w.safe),
        });
  const lines = room.touch ? wrap(g, words, width - 2 * BESIDE) : [words];
  lines.forEach((line, i) =>
    text(line, x, bar + (room.touch ? 27 + 15 * i : 32), saved && !burnt ? GOOD : DANGER),
  );
  g.textAlign = 'left';
}

/** Whether one gets away from the own bomb if it is dropped now and one flies straight on. */
export function escape(w: Warning): [words: string, colour: string] {
  if (harmless(w)) return [t('far enough'), GOOD];
  return [w.flash < w.cool ? t('burnt') : t('too close'), DANGER];
}
