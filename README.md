# Dogfights 3D

**English** · [Čeština](README.cs.md)

Air combat in the browser with a real flight model. The Spitfire Mk Ia and the Bf 109 E fly on lift,
drag and engine power computed for every part of the wing, and they reach the speeds, climb rates and
turning circles measured in 1938–1940.

The game grows out of the 2D [Dogfights](https://github.com/djancz/dogfights).

> **Status:** in development, see [docs/roadmap.md](docs/roadmap.md).

## Running

Needs Node.js 24 or newer and [pnpm](https://pnpm.io) (`corepack enable`).

```bash
pnpm install
pnpm dev            # http://localhost:5180
```

## Development

```bash
pnpm verify         # types, lint, format, tests
pnpm flight         # flight tests against historical figures
```

| Folder              | Contents                                                      |
| ------------------- | ------------------------------------------------------------- |
| `packages/shared`   | vectors, seeded randomness, noise                             |
| `packages/aircraft` | aircraft as data with their sources                           |
| `packages/world`    | atmosphere, terrain                                           |
| `packages/sim`      | the deterministic simulation: flight, weapons, damage, pilots |
| `packages/headless` | command line tools: flight tests, duels                       |
| `apps/web`          | the game client: Three.js, input, sound, menus                |

More in [docs/architecture.md](docs/architecture.md) and [docs/physics.md](docs/physics.md).

## Licence

[MIT](LICENSE). Third-party data is listed in [docs/ATTRIBUTIONS.md](docs/ATTRIBUTIONS.md).
Aircraft names are historical references; the project has no connection to their makers.
