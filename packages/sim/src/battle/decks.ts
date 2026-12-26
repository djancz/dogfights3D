import { TARGETS, type FlightDeck } from '@df3d/aircraft';
import { covers, deckMotion, type Field, type Ground } from '@df3d/world';
import { turnOf, type Thing } from './things.ts';
import type { Plane } from './types.ts';

/** The strip on a ship, written anew whenever the ship has moved. */
interface Afloat {
  ship: Thing;
  spec: FlightDeck;
  field: Field & { deck: NonNullable<Field['deck']> };
}

/** Whether a kind of thing has a deck to fly from. */
export const hasDeck = (kind: Thing['kind']): boolean => TARGETS[kind].deck !== undefined;

/**
 * Land and sea with flight decks on them. Each deck is one more strip in `fields`, so that whoever
 * can use an airfield can use a ship; it moves, and its strip with it. A deck that has gone down is a
 * strip nobody can reach any more, so that the numbers of the others stay.
 */
export class Sea implements Ground {
  readonly fields: Field[];
  readonly homeward: Ground['homeward'];
  readonly halfWidth: number;
  readonly halfDepth: number;
  readonly map: Ground['map'];
  private readonly land: Ground;
  private readonly decks: Afloat[] = [];

  constructor(land: Ground) {
    this.land = land;
    this.fields = [...land.fields];
    this.homeward = land.homeward;
    this.halfWidth = land.halfWidth;
    this.halfDepth = land.halfDepth;
    this.map = land.map;
  }

  /** A ship with a deck joins. */
  launch(ship: Thing): void {
    const spec = TARGETS[ship.kind].deck!;
    const field: Afloat['field'] = {
      name: TARGETS[ship.kind].name,
      side: ship.side,
      surface: 'wood',
      x: 0,
      y: 0,
      z: 0,
      heading: 0,
      length: spec.length,
      width: spec.width,
      along: 0,
      across: 0,
      deck: {
        ship: ship.id,
        velocity: { x: 0, z: 0 },
        turn: 0,
        wires: spec.wires.map((w) => w - spec.length / 2),
        island: spec.island,
      },
    };
    this.decks.push({ ship, spec, field });
    this.fields.push(field);
    this.sail();
  }

  /** Brings the strips to where the ships are, or will be in so many seconds. */
  sail(later = 0): void {
    for (const { ship, spec, field } of this.decks) {
      const { position, velocity, heading } = ship;
      // The strip lies ahead of the middle of the ship by −z.
      field.x = position.x + velocity.x * later - Math.sin(heading) * spec.z;
      field.z = position.z + velocity.z * later + Math.cos(heading) * spec.z;
      field.heading = heading;
      field.deck.velocity.x = velocity.x;
      field.deck.velocity.z = velocity.z;
      field.deck.turn = turnOf(ship, this.land);
      if (ship.status === 'whole') field.y = spec.y;
      else {
        field.y = SUNK;
        field.length = field.width = 0;
      }
    }
  }

  deckAt(x: number, z: number, margin = 0): Field | null {
    for (const { field } of this.decks)
      if (field.y > 0 && covers(field, x, z, margin)) return field;
    return null;
  }

  height(x: number, z: number): number {
    return this.deckAt(x, z)?.y ?? this.land.height(x, z);
  }

  isWater(x: number, z: number): boolean {
    return this.deckAt(x, z) === null && this.land.isWater(x, z);
  }

  isBlocked(x: number, z: number): boolean {
    return this.deckAt(x, z) === null && this.land.isBlocked(x, z);
  }
}

/** What stands on a deck for good goes where the ship goes. Returns false when there is no deck below. */
export function carry(p: Plane, ground: Ground, dt: number): boolean {
  const { position, velocity } = p.flight;
  const deck = ground.deckAt?.(position.x, position.z);
  if (!deck) return false;
  deckMotion(velocity, deck, position.x, position.z);
  velocity.y = 0;
  position.x += velocity.x * dt;
  position.z += velocity.z * dt;
  return true;
}

/** Height of a deck that is no longer there. */
const SUNK = -1000;

/** Whether a strip is still there: it is on land, or its ship floats. */
export const usable = (f: Field): boolean => f.y > SUNK;
