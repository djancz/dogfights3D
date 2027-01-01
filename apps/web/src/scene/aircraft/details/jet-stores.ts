import { AIRCRAFT, MISSILES, type AircraftId } from '@df3d/aircraft';
import { WING_BREAK } from '@df3d/sim';
import * as THREE from 'three';
import type { Shape } from '../plans.ts';
import { section } from '../surface.ts';
import { stationAt } from '../body.ts';
import { plate } from './jet-parts.ts';
import type { Bench, Trim } from './parts.ts';

/** Missiles that hang in bays are not seen. */
export const hidden = (id: AircraftId, missile: string): boolean =>
  id === 'su57' || (id === 'f35a' && missile === 'aim120');

/** The part of the aircraft a missile hangs on. */
export function holderOf(id: AircraftId, x: number): 'leftWing' | 'rightWing' | 'hull' {
  if (Math.abs(x) < (AIRCRAFT[id].wing.span / 2) * WING_BREAK) return 'hull';
  return x > 0 ? 'rightWing' : 'leftWing';
}

/** Rails and pylons between the wing and its missiles; they stay when these are gone. */
export function pylons(id: AircraftId, shape: Shape, b: Bench, colour: number): void {
  const { wing } = shape;
  for (const { missile, places } of AIRCRAFT[id].missiles ?? []) {
    if (hidden(id, missile)) continue;
    const { length, diameter } = MISSILES[missile];
    for (const [x, y, z] of places) {
      const parts: Trim[] = [];
      const add = (geometry: THREE.BufferGeometry): void => void parts.push({ geometry, colour });
      const side = Math.sign(x) || 1;
      const t = Math.abs(x) / wing.halfSpan;
      const holder = holderOf(id, x);
      if (t > 0.97) {
        // A long rail closes the tip of the wing; the missile sits on its outer side.
        const from = Math.min(z - length * 0.3, wing.lead(1) - 0.35);
        const to = Math.max(z + length * 0.42, wing.lead(1) + wing.chord(1));
        const inner = wing.halfSpan - 0.03;
        const outer = Math.max(Math.abs(x) - diameter / 2 - 0.01, inner + 0.07);
        const tip = wing.y(1);
        const wide = outer - inner;
        add(
          new THREE.BoxGeometry(wide, 0.11, to - from - 0.24).translate(
            side * (inner + wide / 2),
            tip,
            (from + to) / 2 + 0.12,
          ),
        );
        add(
          new THREE.CylinderGeometry(0.012, wide * 0.62, 0.26, 4, 1)
            .rotateY(Math.PI / 4)
            .rotateX(-Math.PI / 2)
            .scale(1, 0.8, 1)
            .translate(side * (inner + wide / 2), tip, from + 0.12),
        );
      } else {
        const top = y + diameter / 2;
        const rail = Math.min(length * 0.62, 2.2);
        add(new THREE.BoxGeometry(0.085, 0.07, rail).translate(x, top + 0.03, z));
        add(
          new THREE.CylinderGeometry(0.006, 0.055, 0.2, 4, 1)
            .rotateY(Math.PI / 4)
            .rotateX(-Math.PI / 2)
            .translate(x, top + 0.03, z - rail / 2 - 0.095),
        );
        const foot = [z - rail * 0.3, z + rail * 0.42] as const;
        const under = (at: number): number => {
          if (holder === 'hull') return stationAt(shape.fuselage, at).bottom + 0.08;
          const chord = wing.chord(t);
          const c = Math.min(0.92, Math.max(0.03, (at - wing.lead(t)) / chord));
          return wing.y(t) + section(c, wing.thickness(t), wing.camber, false) * chord + 0.012;
        };
        const lead = holder === 'hull' ? foot[0] : Math.max(foot[0] + 0.12, wing.lead(t) + 0.06);
        const rear =
          holder === 'hull'
            ? foot[1]
            : Math.min(Math.max(foot[1] + 0.1, lead + 0.7), wing.lead(t) + wing.chord(t) * 0.86);
        add(
          plate(
            [
              [x, top + 0.05, foot[0]],
              [x, top + 0.05, foot[1]],
              [x, under(rear), rear],
              [x, under(lead), lead],
            ],
            0.07,
          ),
        );
      }
      (holder === 'hull' ? b.plain : b.wingTrim[holder]).push(...parts);
    }
  }
}
