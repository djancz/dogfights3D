# Working on Dogfights 3D

Guidelines for everyone who changes this repository, people and coding agents alike.

## What this is

A 3D air combat game for the browser with a real flight model. `docs/roadmap.md` says which phase
is active; do not build later phases early. `docs/architecture.md` describes the parts,
`docs/physics.md` the flight model and how it is checked.

## Commands

```bash
pnpm install
pnpm dev          # game client on :5180
pnpm verify       # types, lint, format and tests side by side; run before every commit
pnpm test         # unit and simulation tests
pnpm test:e2e     # browser tests against a production build (run `pnpm build` first)
pnpm flight       # flight tests of every aircraft against the historical figures
pnpm duel 2xspitfire1a@0.5 2xbf109e4@0.5   # bot against bot
pnpm match mode=team year=1944 battles=4       # battles with the rules of online play
pnpm match mode=assault scenario=ramp battles=8   # attack and defence: convoy, radar, ramp, marck
pnpm net          # eight players on slow and uneven lines, in a time of its own
pnpm server       # server for online play on :5188, with the built client
docker compose up -d --build   # the same in a container, see docs/server.md
node tools/shoot.mjs <folder> fly="game.freeFlight('spitfire1a'); game.run(2)"   # screenshots
```

GitHub runs the same checks and a build for every pull request (`.github/workflows/verify.yml`). It does not run
the browser tests; run those before you open one. They need the engines of Chrome and Safari
(`pnpm exec playwright install chromium webkit`); `e2e/phone.spec.ts` runs in both, at the size of a phone.

## Rules that must hold

1. **The simulation is deterministic.** `shared`, `aircraft`, `world`, `sim`, `campaign`, `match` and `net`
   never use `Math.random()`, clocks, the DOM or Node. Randomness comes from the seeded generator, time only
   from fixed steps of 1/120 s. ESLint enforces this.
2. **Imports go one way:** `shared` → `aircraft`, `world` → `sim` → `campaign` → `match` → `net` →
   `headless`, `web`, `server`.
   Nothing below `apps/web` imports Three.js or React.
3. **One kind of command.** Players, bots and remote players all send a `PilotCommand`. Bots fly the
   same flight model and see only what a pilot could see.
4. **The client talks to the game through `Session`,** whether the battle runs in the same page or on
   a server.
5. **Aircraft and battlefields are data.** No rule in the simulation names an aircraft type. Every
   group of numbers says where it comes from: `verified`, `derived` or `estimated`. An estimate is
   never presented as a fact.
6. **The server keeps no records.** Names and addresses of players stay in memory and never reach a log or
   a file. Everything that comes from a client is read item by item.
7. **Flight tests are gates.** A change of the flight model or of an aircraft keeps
   `references.test.ts` green. Fix the model, do not widen the tolerance.

## Style

- TypeScript strict, ES modules, only erasable syntax; relative imports with `.ts`.
- Packages export their source, nothing is built except the web client.
- SI units and radians; degrees and historical units only in data files.
- Files stay under 700 lines of code (ESLint). Split by responsibility before that.
- Tests stand next to the code as `*.test.ts`.
- All text shown to players goes through `t()` and has a Czech translation.
- `README.md` and `README.cs.md` change together.

## Commits, pull requests and documents

- English, Conventional Commits (`feat:`, `fix:`, `docs:`, `test:`, `chore:`), imperative, signed.
- Describe the change and its technical reason. No quotes from conversations, no notes about who
  asked for or approved something.
- No co-author, "generated with" or other attribution lines for tools.
- No personal data, machine names, private addresses or paths of a home directory.
- Playtest notes stay on the local disk in `docs/playtest/`, which git ignores.

## Assets

Everything is made in code, or CC0, or open data with its notice. Each third-party item stands in
`docs/ATTRIBUTIONS.md` before it is committed. Insignia are limited to roundels, crosses, the white star
on a blue disc and the plain red disc; no flag with rays and no emblem of a party.
