import { AIRCRAFT, type AircraftId } from '@df3d/aircraft';
import { distance, vec, type Vec3 } from '@df3d/shared';
import { buildAirframe, deckFor, signalFor, type Airframe, type Plane } from '@df3d/sim';
import type { HudFrame } from '../hud/hud.ts';
import { onField, type Field } from '@df3d/world';
import type { Session } from './session.ts';

/** So close (m) to the own ship nobody needs a sign that points to it. */
const THERE = 1400;
const frames = new Map<AircraftId, Airframe>();

function frameOf(id: AircraftId): Airframe {
  let f = frames.get(id);
  if (!f) frames.set(id, (f = buildAirframe(AIRCRAFT[id])));
  return f;
}

/** Astern of the ship, on the way to it and not high: about to land, but with the wheels up. */
function comesIn({ flight: s, grounded }: Plane, deck: Field): boolean {
  const { along, across } = onField(deck, s.position.x, s.position.z);
  const closing = s.velocity.x * Math.sin(deck.heading) - s.velocity.z * Math.cos(deck.heading);
  return (
    !grounded &&
    s.gear < 0.5 &&
    along < -500 &&
    along > -3200 &&
    Math.abs(across) < 700 &&
    s.position.y < 420 &&
    closing > 30
  );
}

/** What the display shows of the own carrier: where it is, and the signals of its landing officer. */
export function deckView(session: Session, own: Plane, from: Vec3): HudFrame['deck'] {
  if (!AIRCRAFT[own.type].gear.hook || own.status !== 'flying') return null;
  const deck = deckFor(own, session.ground);
  if (!deck) return null;
  const at = vec(deck.x, deck.y + 30, deck.z);
  const away = distance(from, at);
  return {
    pointer: away < THERE ? null : { at, name: deck.name, distance: away },
    signal: signalFor(own, deck, frameOf(own.type)),
    wheels: comesIn(own, deck),
  };
}
