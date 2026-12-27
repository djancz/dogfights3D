# 5. A flight deck is a strip that moves

Status: accepted, 2026-12-27

## Context

Aircraft take off from carriers and land on them, players as well as bots, in the page and online. Everything
that had to do with airfields was written for land that stands still: contacts of the wheels, the crew that
reloads, the starting places, the way home of bots. A carrier makes 15 m/s and may turn or go down.

## Decision

- A ship whose kind has a `deck` is one more `Field`, with a part that says what a strip on land does not have:
  the way of the ship, the wires, the island. `Sea` wraps the land of a battle, adds these strips to `fields` and moves
  them after every step. Whoever can use an airfield can use a ship.
- Contacts are worked out against what is below. Speed over the ground becomes speed over the deck, also for
  friction, brakes and for judging a hard landing.
- A deck that has gone down stays in the list, without length and out of reach. Bots know
  strips by their number, and the numbers of the others must not change.
- Without a carrier the land is used as it is, so battles over land end exactly as before.
- The hook is part of the undercarriage. A wire stops with the same force all the way, whatever the
  aircraft and its speed.
- Bots fly a circuit measured on the deck and go round again when the approach is wrong. After a landing they are taken
  below, or the deck would soon be full.
- Online nobody sends the position of a deck. The copy of a player moves its own ships, and while it repeats
  commands it puts the decks back to where they were at that step.
- The open sea is a map like any other, of ten kilobytes.

## Consequences

- Missions, battles and free flight begin on a deck by the name of the strip; nothing else had to learn about ships.
- There is no wind and no swell. The speed of the ship is all the wind over the deck, and the deck is always level.
- The two fleets are sixteen kilometres apart, not hundreds. A mission may name the ship as its field, but
  missions over Guadalcanal cannot begin on one: the carriers were far beyond that map.
- A ship with a deck has to be there when a battle begins.
