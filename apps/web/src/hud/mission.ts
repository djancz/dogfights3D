import type { GoalView } from '@df3d/campaign';
import { t } from '../i18n.ts';
import type { MissionView } from '../game/mission-view.ts';
import { CLUSTER, letters, THUMB, type Room } from './room.ts';

/** What the parts of the display share: the canvas, its size, and a legible way to write. */
export interface Pen {
  g: CanvasRenderingContext2D;
  width: number;
  height: number;
  room: Room;
  text(s: string, x: number, y: number, colour: string): void;
}

const INK = '#f4f0e2';
const DONE = '#9fd0ff';
const LOST = '#ff7a5c';
const QUIET = 'rgba(244,240,226,0.78)';

/** How far a goal is: what is still missing, or what may still be lost. */
function progress({ guards, now, of, share }: GoalView): string {
  if (of === 0) return '';
  if (share) return `${now} %`;
  return guards ? t('lost {n}, at most {m}', { n: now, m: of - 1 }) : `${Math.min(now, of)}/${of}`;
}

export const lastName = (name: string): string => name.slice(name.lastIndexOf(' ') + 1);

/** Breaks a sentence into lines that fit. */
export function wrap(g: CanvasRenderingContext2D, s: string, width: number): string[] {
  const lines: string[] = [];
  let line = '';
  for (const word of s.split(' ')) {
    const longer = line ? `${line} ${word}` : word;
    if (line && g.measureText(longer).width > width) {
      lines.push(line);
      line = word;
    } else line = longer;
  }
  return line ? [...lines, line] : lines;
}

/** Where the lines of the goals begin and end. */
const goalLines = ({ width, room }: Pen): { from: number; wide: number } =>
  room.touch
    ? { from: room.left + 20, wide: Math.min(230, width * 0.26) }
    : { from: 46, wide: Math.min(330, width * 0.34) };

function goals(pen: Pen, list: readonly GoalView[], under: number): void {
  const { g, room } = pen;
  const { from, wide } = goalLines(pen);
  const step = room.touch ? 15 : 19;
  const sign = from - 14;
  let y = under > 0 ? under + 14 : 34;
  for (const s of list) {
    const colour = s.state === 'done' ? DONE : s.state === 'lost' ? LOST : s.needed ? INK : QUIET;
    // A ring while it is open, a full disc when it is done, a cross when it is lost.
    g.strokeStyle = g.fillStyle = colour;
    g.lineWidth = 2;
    g.beginPath();
    if (s.state === 'lost') {
      g.moveTo(sign - 5, y - 10);
      g.lineTo(sign + 5, y);
      g.moveTo(sign + 5, y - 10);
      g.lineTo(sign - 5, y);
      g.stroke();
    } else {
      g.arc(sign, y - 5, 5, 0, Math.PI * 2);
      if (s.state === 'done') g.fill();
      else g.stroke();
    }
    g.font = letters(room, s.needed ? 15 : 14, s.needed ? 600 : 500);
    const count = s.state === 'open' ? progress(s) : '';
    for (const line of wrap(g, t(s.text) + (count ? `  ${count}` : ''), wide)) {
      pen.text(line, from, y, colour);
      y += step;
    }
    y += 5;
  }
}

/**
 * Goals in the corner `under` what stands there, and the words on the radio in the middle below, where
 * a radar picture may take away some room on a phone.
 */
export function drawMission(pen: Pen, v: MissionView, under = 0, radar = 0): void {
  const { g, width, height, room } = pen;
  goals(pen, v.goals, under);
  g.textAlign = 'center';
  // Between the thumbs, where nothing hides it.
  const [left, right] = [room.left + THUMB, width - room.right - CLUSTER - radar];
  const wide = room.touch ? right - left : Math.min(620, width * 0.52);
  const line = room.touch ? 17 : 21;
  if (v.radio) {
    g.font = letters(room, 16);
    const { from, name, text } = v.radio;
    const lines = wrap(g, `${t(from)}${name ? ` (${lastName(name)})` : ''}: ${t(text)}`, wide);
    const [x, y] = room.touch ? [(left + right) / 2, room.bottom + 4] : [width / 2, 34];
    lines.forEach((l, i) => pen.text(l, x, height - y - (lines.length - 1 - i) * line, INK));
  }
  if (v.note) {
    g.font = letters(room, 16, 600);
    // In a narrow window it keeps clear of the goals beside it.
    const own = goalLines(pen);
    const free = Math.max(room.touch ? 200 : 240, width - 2 * (own.from + own.wide + 12));
    wrap(g, v.note, Math.min(wide, free)).forEach((l, i) =>
      pen.text(l, width / 2, 84 + i * line, DONE),
    );
  }
  g.textAlign = 'left';
}
