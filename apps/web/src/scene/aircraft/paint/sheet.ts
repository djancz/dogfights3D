import * as THREE from 'three';

/**
 * The livery of an aircraft as drawings in real metres: seen from above, from below and
 * from both sides. The shader projects them onto the model, so geometry needs no unwrapping
 * and a line drawn at a station of the fuselage really runs around it.
 */
export interface Extent {
  /** Width across the wings, and length along the fuselage from `front`. */
  width: number;
  length: number;
  front: number;
  /** Highest point of the side views and their height. */
  top: number;
  height: number;
}

export type View = 'above' | 'below' | 'left' | 'right';

type Point = readonly [number, number];

/** One view: colour and relief, drawn with the coordinates of the aircraft. */
export class Drawing {
  readonly colour: CanvasRenderingContext2D;
  /** Grey 128 = skin, darker = groove, lighter = raised. */
  readonly relief: CanvasRenderingContext2D;
  readonly scale: number;
  readonly place: (a: number, b: number) => [number, number];

  constructor(
    colour: CanvasRenderingContext2D,
    relief: CanvasRenderingContext2D,
    scale: number,
    place: (a: number, b: number) => [number, number],
  ) {
    this.colour = colour;
    this.relief = relief;
    this.scale = scale;
    this.place = place;
  }

  private trace(g: CanvasRenderingContext2D, points: readonly Point[], closed: boolean): void {
    g.beginPath();
    points.forEach((p, i) => {
      const [x, y] = this.place(p[0], p[1]);
      if (i === 0) g.moveTo(x, y);
      else g.lineTo(x, y);
    });
    if (closed) g.closePath();
  }

  fill(points: readonly Point[], style: string): void {
    this.trace(this.colour, points, true);
    this.colour.fillStyle = style;
    this.colour.fill();
  }

  /** Joint between two panels: a groove with a little dirt in it. */
  seam(points: readonly Point[], strength = 1): void {
    this.trace(this.colour, points, false);
    this.colour.lineWidth = Math.max(1, 0.009 * this.scale);
    this.colour.strokeStyle = `rgba(20,20,18,${0.34 * strength})`;
    this.colour.stroke();
    this.trace(this.relief, points, false);
    this.relief.lineWidth = Math.max(1, 0.012 * this.scale);
    this.relief.strokeStyle = `rgba(70,70,70,${0.85 * strength})`;
    this.relief.stroke();
  }

  /** Row of rivets. */
  rivets(points: readonly Point[], spacing = 0.055): void {
    const r = Math.max(0.55, 0.0055 * this.scale);
    for (let i = 1; i < points.length; i++) {
      const [ax, ay] = this.place(...points[i - 1]!);
      const [bx, by] = this.place(...points[i]!);
      const n = Math.floor(Math.hypot(bx - ax, by - ay) / (spacing * this.scale));
      for (let k = 0; k < n; k++) {
        const x = ax + ((bx - ax) * (k + 0.5)) / n;
        const y = ay + ((by - ay) * (k + 0.5)) / n;
        this.relief.fillStyle = 'rgba(178,178,178,0.7)';
        this.relief.fillRect(x - r, y - r, 2 * r, 2 * r);
        this.colour.fillStyle = 'rgba(15,15,12,0.13)';
        this.colour.fillRect(x - r, y - r, 2 * r, 2 * r);
      }
    }
  }

  disc(at: Point, radius: number, style: string): void {
    const [x, y] = this.place(...at);
    this.colour.fillStyle = style;
    this.colour.beginPath();
    this.colour.arc(x, y, radius * this.scale, 0, Math.PI * 2);
    this.colour.fill();
  }

  /** Letters with straight strokes, as they were painted through stencils. */
  text(s: string, at: Point, height: number, style: string, stretch = 0.8): void {
    const g = this.colour;
    const [x, y] = this.place(...at);
    g.save();
    g.translate(x, y);
    g.scale(stretch, 1);
    g.font = `700 ${(height * this.scale * 1.38).toFixed(1)}px "Arial Narrow", Arial, sans-serif`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = style;
    g.fillText(s, 0, height * this.scale * 0.06);
    g.restore();
  }

  /** Soot, oil and dust: a soft streak from one point to another. */
  streak(from: Point, to: Point, wide: number, style: string, strength: number): void {
    const g = this.colour;
    const [ax, ay] = this.place(...from);
    const [bx, by] = this.place(...to);
    g.save();
    g.translate(ax, ay);
    g.rotate(Math.atan2(by - ay, bx - ax));
    const l = Math.hypot(bx - ax, by - ay);
    const w = wide * this.scale;
    for (let i = 0; i < 14; i++) {
      const y = ((i / 13) * 2 - 1) * w;
      const k = 1 - Math.abs((i / 13) * 2 - 1);
      const s = g.createLinearGradient(0, 0, l * (0.55 + 0.45 * k), 0);
      s.addColorStop(0, `rgba(${style},${(strength * k * 0.45).toFixed(3)})`);
      s.addColorStop(0.35, `rgba(${style},${(strength * k * 0.28).toFixed(3)})`);
      s.addColorStop(1, `rgba(${style},0)`);
      g.fillStyle = s;
      g.fillRect(0, y - w / 9, l, w / 4.5);
    }
    g.restore();
  }

  /** Paint worn down to the metal in small flakes around a place. */
  chips(at: Point, size: Point, count: number, random: () => number): void {
    for (let i = 0; i < count; i++) {
      const [x, y] = this.place(
        at[0] + (random() + random() - 1) * size[0],
        at[1] + (random() + random() - 1) * size[1],
      );
      const r = (0.004 + 0.016 * random() ** 3) * this.scale;
      this.colour.fillStyle = `rgba(${176 + random() * 30},${178 + random() * 28},${176 + random() * 28},${0.35 + 0.5 * random()})`;
      this.colour.beginPath();
      this.colour.ellipse(x, y, r, r * (0.4 + 0.6 * random()), random() * 3, 0, 7);
      this.colour.fill();
    }
  }
}

export type Painter = (view: View, d: Drawing) => void;

/**
 * Colours an area by a function of the place, for camouflage. The pattern is drawn small and
 * enlarged, which gives its borders the soft edge of a spray gun.
 */
export function camouflage(
  d: Drawing,
  from: Point,
  to: Point,
  colourAt: (a: number, b: number) => string,
  step = 0.025,
): void {
  const wide = Math.ceil((to[0] - from[0]) / step);
  const high = Math.ceil((to[1] - from[1]) / step);
  const small = document.createElement('canvas');
  small.width = wide;
  small.height = high;
  const s = small.getContext('2d', { willReadFrequently: true })!;
  // A rectangle for every cell is slow, and takes gigabytes of memory on a heavy bomber.
  const image = s.createImageData(wide, high);
  const cells = new Uint32Array(image.data.buffer);
  const known = new Map<string, number>();
  const read = (style: string): number => {
    s.fillStyle = style;
    s.fillRect(0, 0, 1, 1);
    const cell = new Uint32Array(s.getImageData(0, 0, 1, 1).data.buffer)[0]!;
    known.set(style, cell);
    return cell;
  };
  for (let i = 0; i < wide; i++)
    for (let k = 0; k < high; k++) {
      const style = colourAt(from[0] + (i + 0.5) * step, from[1] + (k + 0.5) * step);
      cells[k * wide + i] = known.get(style) ?? read(style);
    }
  s.putImageData(image, 0, 0);
  const [x0, y0] = d.place(...from);
  const [x1, y1] = d.place(from[0] + wide * step, from[1] + high * step);
  const g = d.colour;
  g.save();
  g.imageSmoothingEnabled = true;
  g.translate(x0, y0);
  g.scale((x1 - x0) / wide, (y1 - y0) / high);
  g.drawImage(small, 0, 0);
  g.restore();
}

/** Layers of the finished texture. */
const ABOVE = 0;
const BELOW = 1;
const SIDES = 2;

/** Draws all views and packs colour and relief into one texture array. */
export function paintSheet(e: Extent, columns: number, painter: Painter): THREE.DataArrayTexture {
  const scale = columns / e.width;
  const rows = Math.ceil(Math.max(e.length, e.height * 2) * scale);
  const data = new Uint8Array(columns * rows * 4 * 3);
  const make = (): CanvasRenderingContext2D => {
    const c = document.createElement('canvas');
    c.width = columns;
    c.height = rows;
    return c.getContext('2d', { willReadFrequently: true })!;
  };
  const colour = make();
  const relief = make();
  const clear = (): void => {
    colour.fillStyle = '#808080';
    colour.fillRect(0, 0, columns, rows);
    relief.fillStyle = 'rgb(128,128,128)';
    relief.fillRect(0, 0, columns, rows);
  };
  const keep = (layer: number): void => {
    const a = colour.getImageData(0, 0, columns, rows).data;
    const b = relief.getImageData(0, 0, columns, rows).data;
    const o = layer * columns * rows * 4;
    for (let i = 0; i < a.length; i += 4) {
      data[o + i] = a[i]!;
      data[o + i + 1] = a[i + 1]!;
      data[o + i + 2] = a[i + 2]!;
      data[o + i + 3] = b[i]!;
    }
  };
  const plan = (x: number, z: number): [number, number] => [
    (x + e.width / 2) * scale,
    (z - e.front) * scale,
  ];
  clear();
  painter('above', new Drawing(colour, relief, scale, plan));
  keep(ABOVE);
  clear();
  painter('below', new Drawing(colour, relief, scale, plan));
  keep(BELOW);
  clear();
  // Both sides share a layer: the nose points left above and right below.
  painter(
    'left',
    new Drawing(colour, relief, scale, (z, y) => [(z - e.front) * scale, (e.top - y) * scale]),
  );
  painter(
    'right',
    new Drawing(colour, relief, scale, (z, y) => [
      (e.length - (z - e.front)) * scale,
      (e.height + e.top - y) * scale,
    ]),
  );
  keep(SIDES);
  const t = new THREE.DataArrayTexture(data, columns, rows, 3);
  t.format = THREE.RGBAFormat;
  t.colorSpace = THREE.SRGBColorSpace;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 8;
  t.needsUpdate = true;
  return t;
}

/** Reads the drawings in a shader: `skin(rest, normal)` gives colour and relief. */
export const skinGlsl = (e: Extent, columns: number): string => {
  const scale = columns / e.width;
  const rows = Math.ceil(Math.max(e.length, e.height * 2) * scale);
  const f = (v: number): string => v.toFixed(5);
  return /* glsl */ `
precision highp sampler2DArray;
uniform sampler2DArray uSkin;
vec4 skinPlan(vec3 p, float layer) {
  return texture(uSkin, vec3((p.x + ${f(e.width / 2)}) * ${f(scale / columns)}, (p.z - ${f(e.front)}) * ${f(scale / rows)}, layer));
}
vec4 skinSide(vec3 p, float right) {
  float z = p.z - ${f(e.front)};
  return texture(uSkin, vec3(mix(z, ${f(e.length)} - z, right) * ${f(scale / columns)}, (${f(e.top)} - p.y + right * ${f(e.height)}) * ${f(scale / rows)}, ${SIDES}.0));
}
vec4 skin(vec3 p, vec3 n) {
  float side = smoothstep(0.62, 0.72, abs(n.x));
  vec4 plan = n.y > 0.0 ? skinPlan(p, ${ABOVE}.0) : skinPlan(p, ${BELOW}.0);
  if (side <= 0.0) return plan;
  return mix(plan, skinSide(p, step(0.0, n.x)), side);
}`;
};
