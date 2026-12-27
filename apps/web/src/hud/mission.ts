import type { GoalView } from '@df3d/campaign';
import { t } from '../i18n.ts';
import type { MissionView } from '../game/mission-view.ts';

/** What the parts of the display share: the canvas, its size, and a legible way to write. */
export interface Pen {
  g: CanvasRenderingContext2D;
  width: number;
  height: number;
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

/** Where the goals begin, and how wide their lines may be. */
const MARGIN = 46;
const goalWidth = (width: number): number => Math.min(330, width * 0.34);

function goals(pen: Pen, list: readonly GoalView[]): void {
  const { g } = pen;
  const wide = goalWidth(pen.width);
  let y = 34;
  for (const s of list) {
    const colour = s.state === 'done' ? DONE : s.state === 'lost' ? LOST : s.needed ? INK : QUIET;
    // A ring while it is open, a full disc when it is done, a cross when it is lost.
    g.strokeStyle = g.fillStyle = colour;
    g.lineWidth = 2;
    g.beginPath();
    if (s.state === 'lost') {
      g.moveTo(27, y - 10);
      g.lineTo(37, y);
      g.moveTo(37, y - 10);
      g.lineTo(27, y);
      g.stroke();
    } else {
      g.arc(32, y - 5, 5, 0, Math.PI * 2);
      if (s.state === 'done') g.fill();
      else g.stroke();
    }
    g.font = `${s.needed ? 600 : 500} ${s.needed ? 15 : 14}px system-ui, sans-serif`;
    const count = s.state === 'open' ? progress(s) : '';
    for (const line of wrap(g, t(s.text) + (count ? `  ${count}` : ''), wide)) {
      pen.text(line, MARGIN, y, colour);
      y += 19;
    }
    y += 5;
  }
}

/** Goals in the corner, and what is said on the radio in the middle below. */
export function drawMission(pen: Pen, v: MissionView): void {
  const { g, width, height } = pen;
  goals(pen, v.goals);
  g.textAlign = 'center';
  const wide = Math.min(620, width * 0.52);
  if (v.radio) {
    g.font = '500 16px system-ui, sans-serif';
    const { from, name, text } = v.radio;
    const lines = wrap(g, `${t(from)}${name ? ` (${lastName(name)})` : ''}: ${t(text)}`, wide);
    lines.forEach((l, i) => pen.text(l, width / 2, height - 34 - (lines.length - 1 - i) * 21, INK));
  }
  if (v.note) {
    g.font = '600 16px system-ui, sans-serif';
    // In a narrow window it keeps clear of the goals beside it.
    const free = Math.max(240, width - 2 * (MARGIN + goalWidth(width) + 12));
    wrap(g, v.note, Math.min(wide, free)).forEach((l, i) =>
      pen.text(l, width / 2, 84 + i * 21, DONE),
    );
  }
  g.textAlign = 'left';
}
