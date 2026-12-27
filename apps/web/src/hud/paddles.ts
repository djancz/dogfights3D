import type { Signal } from '@df3d/sim';
import { msg, t } from '../i18n.ts';
import type { Pen } from './mission.ts';

/** Angles of both arms over the horizon (rad), and how far the man leans over. */
const POSE: Readonly<Record<Signal, readonly [left: number, right: number, lean: number]>> = {
  roger: [0, 0, 0],
  high: [0.75, 0.75, 0],
  low: [-0.75, -0.75, 0],
  left: [0.5, -0.5, 0.35],
  right: [-0.5, 0.5, -0.35],
  fast: [0, -1.35, 0],
  slow: [-0.15, 0.15, 0],
  cut: [-1.35, 2.5, 0],
  off: [1.3, 1.3, 0],
};

const WORDS: Readonly<Record<Signal, string>> = {
  roger: msg('Good, go on'),
  high: msg('Too high'),
  low: msg('Too low'),
  left: msg('Come left'),
  right: msg('Come right'),
  fast: msg('Too fast'),
  slow: msg('Too slow'),
  cut: msg('Cut the throttle!'),
  off: msg('Go round again!'),
};

const GOOD = '#a9e08a';
const WARN = '#ffb03a';
const DANGER = '#ff5a3c';

/** The landing signal officer: a man with two paddles, and what he means in words. */
export function drawPaddles(pen: Pen, s: Signal, now: number): void {
  const { g, width, height, room, text } = pen;
  // On a phone the goals reach farther into the picture.
  const x0 = width / 2 - (room.touch ? 70 : 150);
  const colour = s === 'roger' || s === 'cut' ? GOOD : s === 'off' ? DANGER : WARN;
  const [left, right, lean] = POSE[s];
  // Whoever waves off, waves.
  const wave = s === 'off' ? Math.sin(now * 11) * 0.42 : 0;
  g.save();
  g.translate(x0, height * 0.3);
  g.rotate(lean);
  g.strokeStyle = g.fillStyle = colour;
  g.lineCap = 'round';
  g.lineWidth = 3;
  g.beginPath();
  g.arc(0, -29, 5.5, 0, Math.PI * 2);
  g.moveTo(0, -23);
  g.lineTo(0, 4);
  g.moveTo(-7, 26);
  g.lineTo(0, 4);
  g.lineTo(7, 26);
  g.stroke();
  for (const [side, angle] of [
    [-1, left + wave],
    [1, right - wave],
  ] as const) {
    const x = side * Math.cos(angle);
    const y = -Math.sin(angle);
    g.beginPath();
    g.moveTo(0, -18);
    g.lineTo(x * 19, -18 + y * 19);
    g.stroke();
    g.beginPath();
    g.arc(x * 27, -18 + y * 27, 8, 0, Math.PI * 2);
    g.fill();
  }
  g.restore();
  g.textAlign = 'left';
  g.font = '600 17px system-ui, sans-serif';
  text(t(WORDS[s]), x0 + 46, height * 0.3 - 6, colour);
}
