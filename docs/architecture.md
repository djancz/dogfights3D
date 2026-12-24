# Architecture

## Parts

```
shared ──► aircraft ──► sim ──► headless (tools, tests)
   └─────► world ───────┘  └──► web (client) · server (later)
```

| Package    | Knows about                                         | Never touches              |
| ---------- | --------------------------------------------------- | -------------------------- |
| `shared`   | vectors, quaternions, seeded randomness             | anything else              |
| `aircraft` | numbers of real aircraft and weapons, their sources | how they are used          |
| `world`    | atmosphere, terrain heights                         | aircraft                   |
| `sim`      | flight, weapons, damage, bots, rules of a battle    | DOM, Node, Three.js, clock |
| `headless` | flight tests, bot duels, terrain baking             | the browser                |
| `web`      | drawing, input, sound, menus                        | rules of the battle        |

## Axes and units

World: x east, y up, z south. Body: x right, y up, z back, so the nose is −z, as for a Three.js
camera. SI units and radians everywhere except in data files.

## One step of the simulation

The simulation runs at 120 steps per second.

1. Every aircraft gets a `PilotCommand` from a player or a bot.
2. The instructor (`flight/instructor.ts`) turns the command into deflections of the controls.
3. The flight model (`flight/dynamics.ts`) turns deflections into forces, moments and motion.

`FlightState` is plain data: it can be copied, sent over a network and stepped again, which is what
prediction in online play needs.

## Decisions

Architecture decisions are recorded in `docs/adr/`.
