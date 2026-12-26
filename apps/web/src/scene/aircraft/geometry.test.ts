import { AIRCRAFT, AIRCRAFT_IDS } from '@df3d/aircraft';
import { decksOf } from '@df3d/sim';
import type * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { loftBody } from './body.ts';
import { details } from './details/index.ts';
import { SHAPES } from './shapes.ts';
import { LIVERIES } from './skin.ts';
import { surfacePiece } from './surface.ts';

/** Volume enclosed by the triangles; negative when they face inwards. */
function volume(g: THREE.BufferGeometry): number {
  const p = g.getAttribute('position');
  const index = g.getIndex()!;
  let v = 0;
  for (let i = 0; i < index.count; i += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => {
      const n = index.getX(i + k);
      return [p.getX(n), p.getY(n), p.getZ(n)] as const;
    });
    v +=
      a![0] * (b![1] * c![2] - b![2] * c![1]) -
      a![1] * (b![0] * c![2] - b![2] * c![0]) +
      a![2] * (b![0] * c![1] - b![1] * c![0]);
  }
  return v / 6;
}

/** Edges that do not belong to exactly two triangles, corners compared by position. */
function openEdges(g: THREE.BufferGeometry): number {
  const p = g.getAttribute('position');
  const index = g.getIndex()!;
  const key = (n: number): string =>
    [p.getX(n), p.getY(n), p.getZ(n)].map((v) => Math.round(v * 1e4)).join();
  const edges = new Map<string, number>();
  for (let i = 0; i < index.count; i += 3) {
    const corners = [0, 1, 2].map((k) => key(index.getX(i + k)));
    if (new Set(corners).size < 3) continue;
    for (let k = 0; k < 3; k++) {
      const e = [corners[k]!, corners[(k + 1) % 3]!].sort().join('|');
      edges.set(e, (edges.get(e) ?? 0) + 1);
    }
  }
  return [...edges.values()].filter((n) => n % 2 !== 0).length;
}

describe.each(AIRCRAFT_IDS)('%s', (id) => {
  const shape = SHAPES[id];

  const wings = shape.wings?.map((d) => d.plan) ?? [shape.wing];

  it('has an outward-facing hull and the right cockpit opening', () => {
    const body = loftBody(shape.fuselage, 40, 24, shape.openCockpit);
    expect(volume(body)).toBeGreaterThan(0.1);
    if (shape.openCockpit) {
      expect(shape.canopy).toHaveLength(0);
      expect(openEdges(body)).toBeGreaterThan(0);
      expect(details(id, shape).screen?.getIndex()?.count).toBeGreaterThan(0);
    } else {
      expect(openEdges(body)).toBe(0);
      const canopy = loftBody(shape.canopy, 40, 24);
      expect(openEdges(canopy)).toBe(0);
      expect(volume(canopy)).toBeGreaterThan(0.1);
    }
  });

  it('has the right wing spans and aileron decks', () => {
    const decks = decksOf(AIRCRAFT[id]);
    expect(wings.map((w) => w.halfSpan * 2)).toEqual(decks.map((d) => d.span));
    if (shape.wings)
      expect(shape.wings.map((w) => w.ailerons)).toEqual(decks.map((d) => d.ailerons));
  });

  it.each([
    [1, 0, 1, 0, 1],
    [-1, 0, 1, 0, 1],
    [1, 0.6, 0.9, 0.78, 1],
    [-1, 0.6, 0.9, 0.78, 1],
    [1, 0.6, 0.9, 0, 0.78],
    [-1, 0.6, 0.9, 0, 0.78],
  ] as const)(
    'has closed wing pieces: side %i, span %f–%f, chord %f–%f',
    (side, t0, t1, c0, c1) => {
      for (const plan of [...wings, shape.tailplane, shape.fin]) {
        const g = surfacePiece(plan, { side, t0, t1, c0, c1, spanSteps: 8, chordSteps: 8 });
        expect(openEdges(g)).toBe(0);
        expect(volume(g)).toBeGreaterThan(0);
      }
    },
  );

  it('fits on the sheet its livery is drawn on', () => {
    const { extent: e } = LIVERIES[id];
    const { tailplane, fin, finBase, fuselage } = shape;
    // The side views lie across the same sheet as the wings.
    expect(e.length).toBeLessThanOrEqual(e.width);
    for (const wing of wings) expect(wing.halfSpan * 2).toBeLessThan(e.width);
    const front = Math.min(...fuselage.map((s) => s.z));
    expect(front).toBeGreaterThan(e.front);
    for (const plan of [...wings, tailplane, fin])
      for (const t of [0, 0.3, 0.6, 1]) {
        expect(plan.lead(t)).toBeGreaterThan(e.front);
        expect(plan.lead(t) + plan.chord(t)).toBeLessThan(e.front + e.length);
      }
    expect(finBase + fin.halfSpan).toBeLessThan(e.top);
    expect(Math.min(...fuselage.map((s) => s.bottom))).toBeGreaterThan(e.top - e.height);
    for (const g of details(id, shape).skinned) {
      g.computeBoundingBox();
      expect(g.boundingBox!.min.y).toBeGreaterThan(e.top - e.height);
      expect(volume(g)).toBeGreaterThan(0);
    }
  });
});
