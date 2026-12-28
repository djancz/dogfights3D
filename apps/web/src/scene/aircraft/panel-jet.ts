import { AIRCRAFT, MISSILES, type AircraftId } from '@df3d/aircraft';
import { clamp, rotate, vec } from '@df3d/shared';
import { JET_FULL, type FlightState } from '@df3d/sim';
import { speedOfSound } from '@df3d/world';
import { FITTINGS, glare, INK, needle, speedOf, type Dial } from './cockpit.ts';

export const PANEL = { width: 1024, height: 560 };

const KNOTS = 1.94384;
const FEET = 3.28084;
const GREEN = '#6fe08a';
const DIM = 'rgba(111,224,138,0.45)';

type Pen = CanvasRenderingContext2D;

/** The board of a jet: what never moves, and what is drawn over it several times a second. */
export interface Board {
  base(g: Pen): void;
  live(g: Pen, s: FlightState, left: readonly number[]): void;
}

const machOf = (s: FlightState): number =>
  Math.hypot(s.velocity.x, s.velocity.y, s.velocity.z) / speedOfSound(s.position.y);

const headingOf = (s: FlightState): number => {
  const n = rotate(vec(), s.attitude, vec(0, 0, -1));
  return (Math.atan2(n.x, -n.z) / (2 * Math.PI) + 1) % 1;
};

/** Speed of an engine in hundredths of full power; a dead one stands still. */
const turns = (s: FlightState, i: number): number =>
  (s.health.engines[i] ?? 0) > 0 ? (s.rpm / JET_FULL) * 100 : 0;

/** Heat (°C) behind the turbine, as it goes with speed and afterburner. */
const heatOf = (s: FlightState, i: number): number =>
  clamp((turns(s, i) - 55) / 45, 0, 1) * 520 + (turns(s, i) > 0 ? 330 : 20) + 60 * s.inflow;

const around = (value: number, most: number): number => 0.62 + 0.76 * clamp(value / most, 0, 1);

const scale = (values: readonly number[], most: number): (readonly [number, string])[] =>
  values.map((v) => [around(v, most), String(v)] as const);

function face(g: Pen, x: number, y: number, r: number, rim: string): void {
  g.fillStyle = rim;
  g.beginPath();
  g.arc(x, y, r + 6, 0, 7);
  g.fill();
  g.fillStyle = '#0c0d0e';
  g.beginPath();
  g.arc(x, y, r, 0, 7);
  g.fill();
}

function marks(g: Pen, d: Dial): void {
  g.fillStyle = INK;
  g.strokeStyle = INK;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = `600 ${d.r > 60 ? 13 : 10}px Arial, sans-serif`;
  g.fillText(d.title, d.x, d.y + d.r * 0.45);
  for (const [turn, text] of d.marks) {
    const a = turn * Math.PI * 2 - Math.PI / 2;
    g.lineWidth = 2.5;
    g.beginPath();
    g.moveTo(d.x + Math.cos(a) * (d.r - 3), d.y + Math.sin(a) * (d.r - 3));
    g.lineTo(d.x + Math.cos(a) * (d.r - 12), d.y + Math.sin(a) * (d.r - 12));
    g.stroke();
    g.font = `600 ${d.r > 60 ? 16 : 12}px Arial, sans-serif`;
    g.fillText(text, d.x + Math.cos(a) * (d.r - 23), d.y + Math.sin(a) * (d.r - 23));
  }
}

function hands(g: Pen, d: Dial, s: FlightState): void {
  if (d.second) needle(g, d, d.second(s), 0.6, d.r * 0.06);
  needle(g, d, d.needle(s), 0.86, d.r * 0.05);
  g.fillStyle = '#26262a';
  g.beginPath();
  g.arc(d.x, d.y, d.r * 0.1, 0, 7);
  g.fill();
  glare(g, d.x, d.y, d.r);
}

/** Sky, ground and the aircraft between them, inside of the current clip. */
function ball(
  g: Pen,
  s: FlightState,
  x: number,
  y: number,
  r: number,
  sky: string,
  ground: string,
): void {
  const up = rotate(vec(), s.attitude, vec(0, 1, 0));
  const right = rotate(vec(), s.attitude, vec(1, 0, 0));
  const nose = rotate(vec(), s.attitude, vec(0, 0, -1));
  const perDegree = r / 32;
  const pitch = (Math.asin(clamp(nose.y, -1, 1)) * 180) / Math.PI;
  g.save();
  g.translate(x, y);
  g.rotate(-Math.atan2(-right.y, up.y));
  g.translate(0, pitch * perDegree);
  const far = r * 9;
  g.fillStyle = sky;
  g.fillRect(-far, -far, far * 2, far);
  g.fillStyle = ground;
  g.fillRect(-far, 0, far * 2, far);
  g.strokeStyle = '#e9ebe6';
  g.fillStyle = '#e9ebe6';
  g.lineWidth = Math.max(1.5, r / 34);
  g.font = `600 ${Math.round(r / 6.5)}px Arial, sans-serif`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  for (let a = -90; a <= 90; a += 10) {
    if (Math.abs(a - pitch) > 60) continue;
    const half = a === 0 ? far : a % 20 ? r * 0.2 : r * 0.36;
    g.beginPath();
    g.moveTo(-half, -a * perDegree);
    g.lineTo(half, -a * perDegree);
    g.stroke();
    if (a !== 0 && a % 20 === 0) g.fillText(String(Math.abs(a)), half + r * 0.15, -a * perDegree);
  }
  g.restore();
  g.strokeStyle = '#f0a93a';
  g.lineWidth = Math.max(2.5, r / 20);
  g.beginPath();
  g.moveTo(x - r * 0.55, y);
  g.lineTo(x - r * 0.2, y);
  g.lineTo(x, y + r * 0.14);
  g.lineTo(x + r * 0.2, y);
  g.lineTo(x + r * 0.55, y);
  g.stroke();
}

function roundBall(
  g: Pen,
  s: FlightState,
  x: number,
  y: number,
  r: number,
  sky: string,
  ground: string,
) {
  g.save();
  g.beginPath();
  g.arc(x, y, r, 0, 7);
  g.clip();
  ball(g, s, x, y, r, sky, ground);
  g.restore();
  glare(g, x, y, r);
}

/** A card that turns under a fixed mark. */
function compass(g: Pen, x: number, y: number, r: number, turn: number, ink: string): void {
  g.save();
  g.translate(x, y);
  g.rotate(-turn * Math.PI * 2);
  g.strokeStyle = ink;
  g.fillStyle = ink;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  for (let i = 0; i < 36; i++) {
    g.lineWidth = i % 3 ? 1.2 : 2.4;
    g.beginPath();
    g.moveTo(0, -r + 3);
    g.lineTo(0, -r + (i % 3 ? 9 : 14));
    g.stroke();
    if (i % 3 === 0) {
      g.font = `700 ${Math.round(r * 0.2)}px Arial, sans-serif`;
      g.fillText(i % 9 ? String(i) : 'NESW'[i / 9]!, 0, -r + r * 0.34);
    }
    g.rotate(Math.PI / 18);
  }
  g.restore();
  g.strokeStyle = '#f0a93a';
  g.lineWidth = 3;
  g.beginPath();
  g.moveTo(x, y - r - 2);
  g.lineTo(x, y - r + 12);
  g.moveTo(x, y - r * 0.42);
  g.lineTo(x, y + r * 0.36);
  g.moveTo(x - r * 0.3, y);
  g.lineTo(x + r * 0.3, y);
  g.stroke();
}

function backing(g: Pen, colour: string, seed: string): void {
  const { width, height } = PANEL;
  g.fillStyle = colour;
  g.fillRect(0, 0, width, height);
  g.fillStyle = seed;
  // Small wear on the paint, always in the same places.
  for (let i = 0; i < 900; i++)
    g.fillRect((i * 397.13) % width, (i * 211.7) % height, 1 + (i % 4), 1 + (i % 2));
  const shade = g.createLinearGradient(0, 0, 0, height);
  shade.addColorStop(0, 'rgba(0,0,0,0.55)');
  shade.addColorStop(0.25, 'rgba(0,0,0,0.05)');
  shade.addColorStop(1, 'rgba(0,0,0,0.3)');
  g.fillStyle = shade;
  g.fillRect(0, 0, width, height);
}

function screws(g: Pen, x: number, y: number, w: number, h: number): void {
  g.fillStyle = 'rgba(190,195,190,0.5)';
  for (const [a, b] of [
    [x, y],
    [x + w, y],
    [x, y + h],
    [x + w, y + h],
  ] as const) {
    g.beginPath();
    g.arc(a, b, 3.5, 0, 7);
    g.fill();
  }
}

/** Frame of a display with a row of keys on every side. */
function bezel(g: Pen, x: number, y: number, size: number): void {
  g.fillStyle = '#1a1c1d';
  g.fillRect(x - 26, y - 26, size + 52, size + 52);
  g.fillStyle = '#4a4e50';
  for (let i = 0; i < 5; i++) {
    const at = (size * (i + 0.5)) / 5 - 9;
    g.fillRect(x + at, y - 21, 18, 13);
    g.fillRect(x + at, y + size + 8, 18, 13);
    g.fillRect(x - 21, y + at, 13, 18);
    g.fillRect(x + size + 8, y + at, 13, 18);
  }
  g.fillStyle = '#050907';
  g.fillRect(x, y, size, size);
}

function row(g: Pen, x: number, y: number, wide: number, name: string, value: string): void {
  g.textAlign = 'left';
  g.fillText(name, x, y);
  g.textAlign = 'right';
  g.fillText(value, x + wide, y);
}

/** What still hangs under the wings, by kind. */
function stores(id: AircraftId, left: readonly number[]): [string, number, number][] {
  return (AIRCRAFT[id].missiles ?? []).map(({ missile, places }, i) => [
    MISSILES[missile].name,
    left[i] ?? 0,
    places.length,
  ]);
}

const thousands = (s: FlightState): string => String(Math.round((s.position.y * FEET) / 10) * 10);

function falcon(id: AircraftId): Board {
  const { speeds } = FITTINGS[id];
  const fuel = AIRCRAFT[id].mass.fuel;
  const list: Dial[] = [
    {
      x: 398,
      y: 118,
      r: 58,
      title: 'KNOTS',
      needle: (s) => 0.04 + 0.92 * clamp((speedOf(s) * KNOTS) / 800, 0, 1),
      marks: speeds.map((v) => [0.04 + (0.92 * v) / 800, String(v / 100)] as const),
    },
    {
      x: 626,
      y: 118,
      r: 58,
      title: 'ALT',
      needle: (s) => ((s.position.y * FEET) / 1000) % 1,
      second: (s) => ((s.position.y * FEET) / 10_000) % 1,
      marks: Array.from({ length: 10 }, (_, i) => [i / 10, String(i)] as const),
    },
    {
      x: 398,
      y: 262,
      r: 46,
      title: 'MACH',
      needle: (s) => around(machOf(s), 2),
      marks: scale([0, 0.5, 1, 1.5, 2], 2),
    },
    {
      x: 626,
      y: 262,
      r: 46,
      title: 'VVI',
      needle: (s) => 0.75 + clamp(s.velocity.y / 260, -0.42, 0.42),
      marks: [
        [0.75, '0'],
        [0.95, '10'],
        [0.55, '10'],
        [0.15, '20'],
        [0.35, '20'],
      ],
    },
    {
      x: 958,
      y: 74,
      r: 42,
      title: 'RPM %',
      needle: (s) => around(turns(s, 0), 110),
      marks: scale([0, 50, 100], 110),
    },
    {
      x: 958,
      y: 184,
      r: 42,
      title: 'FTIT',
      needle: (s) => around(heatOf(s, 0), 1100),
      marks: scale([2, 6, 10], 11),
    },
    {
      x: 958,
      y: 294,
      r: 42,
      title: 'NOZ %',
      needle: (s) => around(8 + 90 * s.inflow + 40 * clamp((70 - turns(s, 0)) / 30, 0, 1), 100),
      marks: scale([0, 50, 100], 100),
    },
    {
      x: 958,
      y: 418,
      r: 46,
      title: 'FUEL',
      needle: (s) => around(s.fuel, fuel),
      marks: [
        [0.62, '0'],
        [1, '½'],
        [1.38, '1'],
      ],
    },
  ];
  const screen = { size: 210, y: 208 };
  const [lx, rx] = [72, 700];
  return {
    base(g) {
      backing(g, '#33383a', 'rgba(210,215,210,0.05)');
      g.fillStyle = '#26292b';
      g.fillRect(330, 40, 364, 520);
      screws(g, 342, 52, 340, 490);
      bezel(g, lx, screen.y, screen.size);
      bezel(g, rx, screen.y, screen.size);
      for (const d of list) {
        face(g, d.x, d.y, d.r, '#4a4f51');
        marks(g, d);
      }
      face(g, 512, 196, 66, '#4a4f51');
      face(g, 512, 398, 88, '#4a4f51');
      // Warning lights under the hood, all of them dark.
      for (let i = 0; i < 6; i++) {
        g.fillStyle = '#17191a';
        g.fillRect(70 + i * 40, 74, 34, 22);
        g.fillStyle = i % 2 ? '#3d3118' : '#3a1a18';
        g.fillRect(73 + i * 40, 77, 28, 16);
      }
      g.fillStyle = '#101112';
      g.fillRect(70, 112, 234, 38);
      g.fillStyle = 'rgba(200,205,200,0.6)';
      g.font = '600 13px Arial, sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText('MASTER ARM', 128, 131);
      g.fillStyle = '#b9bcb8';
      g.fillRect(236, 118, 10, 24);
    },
    live(g, s, left) {
      roundBall(g, s, 512, 196, 64, '#5d7f97', '#5a4431');
      compass(g, 512, 398, 84, headingOf(s), INK);
      for (const d of list) hands(g, d, s);
      g.textBaseline = 'middle';
      g.fillStyle = GREEN;
      g.strokeStyle = DIM;
      g.lineWidth = 2;
      g.font = '600 21px "Courier New", monospace';
      // Left: the aircraft from above with its weapons.
      row(g, lx + 14, screen.y + 22, 182, 'SMS', 'AAM');
      stores(id, left).forEach(([name, have, all], i) => {
        row(g, lx + 14, screen.y + 66 + i * 58, 182, name, `${have}/${all}`);
        for (let k = 0; k < all; k++) {
          const x = lx + 14 + k * 30;
          const y = screen.y + 82 + i * 58;
          if (k < have) g.fillRect(x, y, 22, 7);
          else g.strokeRect(x, y, 22, 7);
        }
      });
      // Right: heading, load and angle in numbers over a grid of the radar.
      g.beginPath();
      for (let i = 1; i < 4; i++) {
        g.moveTo(rx + (screen.size * i) / 4, screen.y + 40);
        g.lineTo(rx + (screen.size * i) / 4, screen.y + screen.size - 40);
        g.moveTo(rx + 8, screen.y + (screen.size * i) / 4);
        g.lineTo(rx + screen.size - 8, screen.y + (screen.size * i) / 4);
      }
      g.stroke();
      const course = String(Math.round(headingOf(s) * 360) % 360).padStart(3, '0');
      row(g, rx + 12, screen.y + 22, 186, `HDG`, course);
      row(g, rx + 12, screen.y + screen.size - 20, 186, `${s.load.toFixed(1)}G`, thousands(s));
      g.save();
      g.beginPath();
      g.rect(rx, screen.y + 40, screen.size, screen.size - 80);
      g.clip();
      const up = rotate(vec(), s.attitude, vec(0, 1, 0));
      const right = rotate(vec(), s.attitude, vec(1, 0, 0));
      const nose = rotate(vec(), s.attitude, vec(0, 0, -1));
      g.translate(rx + screen.size / 2, screen.y + screen.size / 2);
      g.rotate(-Math.atan2(-right.y, up.y));
      g.strokeStyle = GREEN;
      g.beginPath();
      const y = clamp(nose.y * 110, -60, 60);
      g.moveTo(-90, y);
      g.lineTo(-20, y);
      g.moveTo(20, y);
      g.lineTo(90, y);
      g.stroke();
      g.restore();
    },
  };
}

/** Turquoise boards with round dials, one screen on the upper right. */
function mikoyan(id: AircraftId, board: string): Board {
  const { speeds } = FITTINGS[id];
  const fuel = AIRCRAFT[id].mass.fuel;
  const both = (of: (s: FlightState, i: number) => number, most: number) => ({
    needle: (s: FlightState): number => around(of(s, 0), most),
    second: (s: FlightState): number => around(of(s, 1), most),
  });
  const list: Dial[] = [
    {
      x: 250,
      y: 130,
      r: 76,
      title: 'KM/H ×100',
      needle: (s) => 0.04 + 0.92 * clamp((speedOf(s) * 3.6) / 1400, 0, 1),
      marks: speeds.map((v) => [0.04 + (0.92 * v) / 1400, String(v / 100)] as const),
    },
    {
      x: 250,
      y: 318,
      r: 76,
      title: 'M',
      needle: (s) => (s.position.y / 1000) % 1,
      second: (s) => (s.position.y / 10_000) % 1,
      marks: Array.from({ length: 10 }, (_, i) => [i / 10, String(i)] as const),
    },
    {
      x: 98,
      y: 210,
      r: 52,
      title: 'M',
      needle: (s) => around(machOf(s), 2.5),
      marks: scale([0, 1, 2], 2.5),
    },
    {
      x: 98,
      y: 354,
      r: 46,
      title: 'G',
      needle: (s) => around(s.load + 3, 13),
      marks: [-3, 0, 5, 10].map((v) => [around(v + 3, 13), String(v)] as const),
    },
    {
      x: 604,
      y: 170,
      r: 62,
      title: 'M/S',
      needle: (s) => 0.75 + clamp(s.velocity.y / 480, -0.42, 0.42),
      marks: [
        [0.75, '0'],
        [0.958, '100'],
        [0.542, '100'],
        [0.167, '200'],
        [0.333, '200'],
      ],
    },
    { x: 604, y: 330, r: 58, title: '% RPM', ...both(turns, 110), marks: scale([0, 50, 100], 110) },
    {
      x: 744,
      y: 372,
      r: 46,
      title: '°C ×100',
      ...both(heatOf, 1100),
      marks: scale([2, 6, 10], 11),
    },
    {
      x: 862,
      y: 372,
      r: 46,
      title: 'KG',
      needle: (s) => around(s.fuel, fuel),
      marks: [
        [0.62, '0'],
        [1, String(Math.round(fuel / 2000))],
        [1.38, String(Math.round(fuel / 1000))],
      ],
    },
  ];
  const tv = { x: 716, y: 72, w: 226, h: 196 };
  return {
    base(g) {
      backing(g, board, 'rgba(20,40,40,0.12)');
      g.strokeStyle = 'rgba(10,30,30,0.5)';
      g.lineWidth = 3;
      g.strokeRect(330, 40, 196, 480);
      for (const [x, y, w, h] of [
        [340, 50, 176, 460],
        [30, 30, 270, 500],
        [690, 30, 300, 500],
      ] as const)
        screws(g, x, y, w, h);
      for (const d of list) {
        face(g, d.x, d.y, d.r, '#20292a');
        marks(g, d);
      }
      face(g, 428, 150, 84, '#20292a');
      face(g, 428, 352, 84, '#20292a');
      g.fillStyle = '#15191a';
      g.fillRect(tv.x - 22, tv.y - 22, tv.w + 44, tv.h + 44);
      g.fillStyle = '#061009';
      g.fillRect(tv.x, tv.y, tv.w, tv.h);
      // Lights and switches along the lower edge.
      for (let i = 0; i < 14; i++) {
        g.fillStyle = '#1b2122';
        g.fillRect(70 + i * 66, 474, 40, 24);
        g.fillStyle = ['#5a2420', '#5f4a1c', '#24452c'][i % 3]!;
        g.fillRect(74 + i * 66, 478, 32, 16);
      }
      g.fillStyle = 'rgba(235,240,235,0.75)';
      for (let i = 0; i < 6; i++) g.fillRect(700 + i * 44, 440, 8, 20);
      // White line that shows where the middle of the stick belongs.
      g.fillRect(425, 446, 6, 110);
    },
    live(g, s, left) {
      roundBall(g, s, 428, 150, 82, '#6f9db8', '#6b4a30');
      compass(g, 428, 352, 82, headingOf(s), INK);
      for (const d of list) hands(g, d, s);
      g.fillStyle = GREEN;
      g.strokeStyle = DIM;
      g.lineWidth = 2;
      g.font = '600 22px "Courier New", monospace';
      g.textBaseline = 'middle';
      const { x, y, w, h } = tv;
      row(
        g,
        x + 10,
        y + 20,
        w - 20,
        String(Math.round(speedOf(s) * 3.6)),
        String(Math.round(s.position.y / 10) * 10),
      );
      g.beginPath();
      g.moveTo(x + w / 2, y + 44);
      g.lineTo(x + w / 2, y + h - 58);
      g.moveTo(x + 16, y + h / 2 - 8);
      g.lineTo(x + w - 16, y + h / 2 - 8);
      g.stroke();
      stores(id, left).forEach(([name, have], i) =>
        row(g, x + 10, y + h - 40 + i * 24, w - 20, name, '▮'.repeat(have) || '0'),
      );
    },
  };
}

/** One sheet of glass from wall to wall, divided into windows. */
function lightning(id: AircraftId): Board {
  const { nation, mass } = AIRCRAFT[id];
  const fuel = mass.fuel;
  const metric = nation === 'SU';
  const [top, bottom] = [70, 540];
  const windows = [
    [14, 236],
    [262, 244],
    [518, 244],
    [774, 236],
  ] as const;
  const SOFT = '#9fc7d6';
  const bar = (
    g: Pen,
    x: number,
    y: number,
    w: number,
    share: number,
    name: string,
    value: string,
  ): void => {
    g.fillStyle = SOFT;
    g.font = '600 17px Arial, sans-serif';
    row(g, x, y, w, name, value);
    g.fillStyle = '#18262d';
    g.fillRect(x, y + 14, w, 13);
    g.fillStyle = share < 0.2 ? '#e0a23c' : '#4fc3a1';
    g.fillRect(x, y + 14, w * clamp(share, 0, 1), 13);
  };
  return {
    base(g) {
      backing(g, '#101314', 'rgba(200,205,205,0.02)');
      g.fillStyle = '#04080a';
      g.fillRect(6, 12, 1012, 536);
      g.strokeStyle = '#25424d';
      g.lineWidth = 2;
      g.strokeRect(12, 18, 1000, 40);
      for (const [x, w] of windows) {
        g.fillStyle = '#071319';
        g.fillRect(x, top, w, bottom - top);
        g.strokeRect(x, top, w, bottom - top);
      }
    },
    live(g, s, left) {
      g.textBaseline = 'middle';
      g.font = '700 21px Arial, sans-serif';
      g.fillStyle = '#d6ecf3';
      row(
        g,
        26,
        39,
        210,
        'FUEL',
        metric
          ? `${Math.round(s.fuel / 10) * 10} KG`
          : `${Math.round((s.fuel * 2.20462) / 100) * 100} LB`,
      );
      row(g, 276, 39, 200, 'MACH', machOf(s).toFixed(2));
      row(g, 532, 39, 200, 'G', s.load.toFixed(1));
      row(g, 788, 39, 206, 'ENG', `${Math.round(turns(s, 0))} %`);
      // Engine and fuel.
      const [ex, ew] = windows[0];
      bar(
        g,
        ex + 16,
        top + 32,
        ew - 32,
        turns(s, 0) / 100,
        'ENGINE',
        `${Math.round(turns(s, 0))} %`,
      );
      bar(
        g,
        ex + 16,
        top + 96,
        ew - 32,
        heatOf(s, 0) / 1000,
        'EGT',
        `${Math.round(heatOf(s, 0))} °C`,
      );
      bar(g, ex + 16, top + 160, ew - 32, s.inflow, 'AFTERBURNER', s.inflow > 0.05 ? 'LIT' : 'OFF');
      bar(
        g,
        ex + 16,
        top + 224,
        ew - 32,
        s.fuel / fuel,
        'FUEL',
        `${Math.round((s.fuel / fuel) * 100)} %`,
      );
      g.fillStyle = SOFT;
      g.font = '600 17px Arial, sans-serif';
      row(
        g,
        ex + 16,
        top + 300,
        ew - 32,
        'GEAR',
        s.gear > 0.98 ? 'DOWN' : s.gear < 0.02 ? 'UP' : '…',
      );
      row(g, ex + 16, top + 330, ew - 32, 'FLAPS', `${Math.round(s.flaps * 100)} %`);
      row(g, ex + 16, top + 360, ew - 32, 'BRAKES', s.brakes > 0.05 ? 'ON' : 'OFF');
      // Horizon with speed and height beside it, over two windows.
      const hx = windows[1][0];
      const hw = windows[2][0] + windows[2][1] - hx;
      const hh = 300;
      g.save();
      g.beginPath();
      g.rect(hx + 2, top + 2, hw - 4, hh);
      g.clip();
      ball(g, s, hx + hw / 2, top + hh / 2, 132, '#1f5f86', '#5b4127');
      g.restore();
      const speed = metric
        ? ([hx + 12, 'KM/H', String(Math.round(speedOf(s) * 3.6))] as const)
        : ([hx + 12, 'KT', String(Math.round(speedOf(s) * KNOTS))] as const);
      const height = metric
        ? ([hx + hw - 122, 'M', String(Math.round(s.position.y / 10) * 10)] as const)
        : ([hx + hw - 122, 'FT', thousands(s)] as const);
      for (const [x, name, value] of [speed, height]) {
        g.fillStyle = 'rgba(3,12,16,0.78)';
        g.fillRect(x, top + hh / 2 - 24, 110, 48);
        g.strokeStyle = SOFT;
        g.lineWidth = 2;
        g.strokeRect(x, top + hh / 2 - 24, 110, 48);
        g.fillStyle = '#e8f4f7';
        g.font = '700 27px Arial, sans-serif';
        g.textAlign = 'center';
        g.fillText(value, x + 55, top + hh / 2 + 1);
        g.font = '600 14px Arial, sans-serif';
        g.fillText(name, x + 55, top + hh / 2 + 38);
      }
      g.save();
      g.beginPath();
      g.rect(hx + 2, top + hh + 4, hw - 4, bottom - top - hh - 6);
      g.clip();
      compass(g, hx + hw / 2, top + hh + 160, 140, headingOf(s), SOFT);
      g.restore();
      // Missiles on board, each kind with one mark for every place.
      const [mx, mw] = windows[3];
      g.fillStyle = '#d6ecf3';
      g.font = '700 19px Arial, sans-serif';
      row(g, mx + 16, top + 30, mw - 32, 'STORES', '');
      stores(id, left).forEach(([name, have, all], i) => {
        const y = top + 80 + i * 128;
        g.fillStyle = SOFT;
        g.font = '600 18px Arial, sans-serif';
        row(g, mx + 16, y, mw - 32, name, `${have}`);
        for (let k = 0; k < all; k++) {
          const x = mx + 30 + k * 44;
          g.fillStyle = k < have ? '#4fc3a1' : '#1b2b32';
          g.beginPath();
          g.moveTo(x, y + 88);
          g.lineTo(x, y + 36);
          g.lineTo(x + 7, y + 20);
          g.lineTo(x + 14, y + 36);
          g.lineTo(x + 14, y + 88);
          g.fill();
        }
      });
      glare(g, 330, 160, 420);
    },
  };
}

const BOARDS: Partial<Record<AircraftId, (id: AircraftId) => Board>> = {
  f16a: falcon,
  mig29: (id) => mikoyan(id, '#4c8d89'),
  su27: (id) => mikoyan(id, '#4a8c92'),
  f35a: lightning,
  f15c: falcon,
  mig21bis: (id) => mikoyan(id, '#4d8f88'),
  jas39c: lightning,
  su57: lightning,
};

export const boardOf = (id: AircraftId): Board => BOARDS[id]!(id);
