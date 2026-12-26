import { AIRCRAFT, AIRCRAFT_IDS } from '@df3d/aircraft';
import { fromHeading, quat, vec } from '@df3d/shared';
import { LEVEL_GROUND } from '@df3d/world';
import { expect, it } from 'vitest';
import { buildGear, touchGround } from './gear.ts';
import { decksOf } from './airframe.ts';
import { createFlight } from './state.ts';

it.each(AIRCRAFT_IDS)('no wing of the %s passes through the ground', (id) => {
  const spec = AIRCRAFT[id];
  const gear = buildGear(spec);
  for (const bank of [-1.3, -0.9, 0.9, 1.3])
    for (const w of decksOf(spec)) {
      const half = w.span / 2;
      const tip = w.rootY + half * Math.tan((w.dihedralDeg * Math.PI) / 180);
      // Height of the centre of gravity with this tip a hand's breadth in the ground.
      const high = half * Math.sin(Math.abs(bank)) - tip * Math.cos(bank) - 0.1;
      const s = createFlight(
        id,
        vec(0, high, 0),
        vec(0, 0, -30),
        fromHeading(quat(), 0, 0, bank),
        50,
      );
      touchGround(s, LEVEL_GROUND, gear, { force: vec(), moment: vec() }, 1 / 120);
      expect(s.touch.belly).toBe(true);
    }
});
