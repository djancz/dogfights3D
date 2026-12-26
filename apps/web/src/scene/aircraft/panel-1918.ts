import { AIRCRAFT } from '@df3d/aircraft';
import { createRng, rotate, vec } from '@df3d/shared';
import type { FlightState } from '@df3d/sim';
import { trueToIndicated } from '@df3d/world';
import * as THREE from 'three';
import { stationAt } from './body.ts';
import type { Dial } from './cockpit.ts';
import type { Shape } from './plans.ts';

export function instruments(s0: FlightState, speeds: readonly number[]): Dial[] {
  const spec = AIRCRAFT[s0.type];
  const british = spec.nation === 'GB';
  const speed = british ? 2.23694 : 3.6;
  const height = british ? 3.28084 : 1;
  const max = speeds.at(-1)!;
  const { engine } = spec;
  if (engine.kind === 'jet') return [];
  const rpm = engine.combat.rpm > 1500 ? 2400 : 1600;
  const turn = (value: number, limit: number): number =>
    0.62 + 0.77 * Math.max(0, Math.min(1, value / limit));
  const marks = (values: readonly number[], limit: number) =>
    values.map((v) => [turn(v, limit), String(v)] as const);
  const gauges: Dial[] = [
    {
      x: 277,
      y: 242,
      r: 91,
      title: british ? 'M.P.H.' : 'km/h',
      needle: (s) =>
        turn(
          speed *
            trueToIndicated(Math.hypot(s.velocity.x, s.velocity.y, s.velocity.z), s.position.y),
          max,
        ),
      marks: marks(speeds, max),
    },
    {
      x: 509,
      y: 192,
      r: 91,
      title: british ? 'FEET' : 'm',
      needle: (s) => (s.position.y * height) / 1000,
      second: (s) => (s.position.y * height) / 10000,
      marks: Array.from({ length: 10 }, (_, i) => [i / 10, String(i)] as const),
    },
    {
      x: 739,
      y: 242,
      r: 89,
      title: 'R.P.M.',
      needle: (s) => turn(s.rpm, rpm),
      marks: marks([4, 8, 12, 16, ...(rpm > 1600 ? [20, 24] : [])], rpm / 100),
    },
    {
      x: 512,
      y: 418,
      r: 78,
      title: '',
      needle: () => 0,
      marks: [],
      second: (s) => {
        const d = rotate(vec(), s.attitude, vec(0, 0, -1));
        return -Math.atan2(d.x, -d.z) / (Math.PI * 2);
      },
    },
    {
      x: 290,
      y: 434,
      r: 63,
      title: british ? 'FUEL' : 'l',
      needle: (s) => turn(s.fuel, spec.mass.fuel),
      marks: [
        [0.62, '0'],
        [1.005, '½'],
        [1.39, '1'],
      ],
    },
  ];
  if (engine.layout !== 'rotary')
    gauges.push({
      x: 732,
      y: 434,
      r: 63,
      title: '°C',
      needle: (s) => turn(s.heat * 75, 100),
      marks: [
        [0.62, '40'],
        [1.005, '90'],
        [1.39, '140'],
      ],
    });
  return gauges;
}

/** Brush varnish and grain on the instrument board. */
export function varnish(g: CanvasRenderingContext2D, width: number, height: number): void {
  const sheen = g.createLinearGradient(0, 0, 0, height);
  sheen.addColorStop(0, '#805636');
  sheen.addColorStop(0.42, '#a47144');
  sheen.addColorStop(1, '#795334');
  g.fillStyle = sheen;
  g.fillRect(0, 0, width, height);
  const random = createRng(1918);
  for (let i = 0; i < 460; i++) {
    const y = random.next() * height;
    g.strokeStyle = i % 4 === 0 ? 'rgba(255,215,164,0.12)' : 'rgba(64,32,12,0.13)';
    g.lineWidth = 0.4 + random.next() * 1.8;
    g.beginPath();
    g.moveTo(0, y);
    g.bezierCurveTo(
      width * 0.3,
      y - 10 * random.next(),
      width * 0.65,
      y + 15 * random.next(),
      width,
      y,
    );
    g.stroke();
  }
}

/** Board follows the upper cross-section at the front of the cockpit. */
export function board(shape: Shape): THREE.BufferGeometry {
  const s = stationAt(shape.fuselage, shape.openCockpit!.front + 0.04);
  const width = 0.64;
  const height = 0.35;
  const edge = new THREE.Shape();
  edge.moveTo(-width / 2, 0);
  edge.lineTo(width / 2, 0);
  edge.lineTo(width / 2, height * 0.62);
  edge.quadraticCurveTo(width * 0.37, height, 0, height);
  edge.quadraticCurveTo(-width * 0.37, height, -width / 2, height * 0.62);
  edge.closePath();
  const g = new THREE.ShapeGeometry(edge, 26);
  const uv = g.getAttribute('uv');
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / width + 0.5, uv.getY(i) / height);
  return g.rotateX(-0.19).translate(0, s.top - height - 0.023, s.z);
}
