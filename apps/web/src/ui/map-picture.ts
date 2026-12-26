import { AIRCRAFT } from '@df3d/aircraft';
import { scaled, type Level, type Mission } from '@df3d/campaign';
import { clamp } from '@df3d/shared';
import { COVER, type Land } from '@df3d/world';
import { t } from '../i18n.ts';

/** The map of a briefing, drawn like a printed one from the heights the game flies over. */
const PAPER: Record<number, readonly [number, number, number]> = {
  [COVER.water]: [172, 198, 206],
  [COVER.grass]: [222, 219, 184],
  [COVER.crops]: [230, 222, 188],
  [COVER.trees]: [176, 193, 146],
  [COVER.town]: [206, 176, 152],
  [COVER.bare]: [226, 216, 190],
  [COVER.marsh]: [202, 211, 184],
  [COVER.waste]: [201, 188, 163],
};
const INK = '#26313a';
const OURS = '#1d4f91';
const THEIRS = '#a8322a';

interface Spot {
  x: number;
  z: number;
}

/** Land and sea with a light from the north-west, one sample per pixel. */
function relief(land: Land, m: Mission['map'], width: number, height: number): ImageData {
  const image = new ImageData(width, height);
  const step = m.width / width;
  for (let j = 0; j < height; j++)
    for (let i = 0; i < width; i++) {
      const x = m.x + (i - width / 2) * step;
      const z = m.z + (j - height / 2) * step;
      const cover = land.coverAt(x, z);
      const water = cover === COVER.water;
      const slope = water
        ? 0
        : (land.height(x + 90, z + 90) - land.height(x - 90, z - 90)) / 255 + 0.0001;
      const shade = clamp(1 - slope * 1.5, 0.72, 1.12);
      // A darker line where land meets water.
      const shore =
        !water && (land.isWater(x + step * 1.3, z) || land.isWater(x, z + step * 1.3)) ? 0.62 : 1;
      const colour = PAPER[cover] ?? PAPER[COVER.grass]!;
      const k = (j * width + i) * 4;
      for (let c = 0; c < 3; c++) image.data[k + c] = colour[c]! * shade * shore;
      image.data[k + 3] = 255;
    }
  return image;
}

/** Draws the map with the way in, the enemy as far as he is known, and the places that matter. */
export function drawMap(
  canvas: HTMLCanvasElement,
  land: Land,
  mission: Mission,
  level: Level,
): void {
  const { map } = mission;
  const ratio = Math.min(window.devicePixelRatio, 2);
  const width = Math.round(canvas.clientWidth * ratio);
  const height = Math.round(canvas.clientHeight * ratio);
  if (width === 0 || height === 0) return;
  canvas.width = width;
  canvas.height = height;
  const g = canvas.getContext('2d')!;
  g.putImageData(relief(land, map, width, height), 0, 0);
  g.scale(ratio, ratio);
  const w = width / ratio;
  const h = height / ratio;
  const px = (p: Spot): [number, number] => [
    ((p.x - map.x) / map.width) * w + w / 2,
    ((p.z - map.z) / map.width) * w + h / 2,
  ];

  const way = (points: readonly Spot[], colour: string): void => {
    const line = points.map(px);
    g.strokeStyle = g.fillStyle = colour;
    g.lineWidth = 2.6;
    g.lineJoin = 'round';
    g.beginPath();
    line.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
    g.stroke();
    const [x, y] = line.at(-1)!;
    const [bx, by] = line.at(-2)!;
    const a = Math.atan2(y - by, x - bx);
    g.beginPath();
    g.moveTo(x + 7 * Math.cos(a), y + 7 * Math.sin(a));
    g.lineTo(x + 7 * Math.cos(a + 2.5), y + 7 * Math.sin(a + 2.5));
    g.lineTo(x + 7 * Math.cos(a - 2.5), y + 7 * Math.sin(a - 2.5));
    g.fill();
  };
  const enemy = AIRCRAFT[mission.own.type].side === 'allies' ? 'axis' : 'allies';
  // Only what is known before the start: groups that enter later come as a surprise.
  for (const f of mission.flights)
    if (f.side === enemy && !f.waits && f.route.length > 0 && scaled(f.count, level) > 0)
      way([f.at, ...f.route], THEIRS);
  const tracks = new Set<string>();
  for (const o of mission.things?.(land, level) ?? []) {
    const key = o.kind === 'flyingBomb' ? `${tracks.size}` : 'train';
    if (!o.track || tracks.has(key) || tracks.size > 2) continue;
    tracks.add(key);
    way(o.track, THEIRS);
  }

  const { at, heading } = mission.own;
  const ahead = map.width * 0.07;
  way([at, { x: at.x + Math.sin(heading) * ahead, z: at.z - Math.cos(heading) * ahead }], OURS);
  g.font = '600 12px system-ui, sans-serif';
  g.textBaseline = 'middle';
  for (const p of mission.marks) {
    const [x, y] = px(p);
    if (x < 0 || x > w || y < 0 || y > h) continue;
    g.fillStyle = INK;
    g.beginPath();
    g.arc(x, y, 3, 0, Math.PI * 2);
    g.fill();
    const name = t(p.name);
    const left = x + 10 + g.measureText(name).width > w;
    g.textAlign = left ? 'right' : 'left';
    g.lineWidth = 3;
    g.strokeStyle = 'rgba(240,236,214,0.85)';
    g.strokeText(name, x + (left ? -8 : 8), y);
    g.fillText(name, x + (left ? -8 : 8), y);
  }
}
