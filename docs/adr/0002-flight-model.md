# 2. Flight model by surfaces, controls by an instructor

Status: accepted, 2026-12-24

## Context

Flight has to feel like a real aircraft and still be playable with a mouse. The types have to differ
by their nature, not by a few speed constants.

## Decision

- Six degrees of freedom; forces are summed over strips of the wing and the tail (`docs/physics.md`).
- Players point where they want to fly. An instructor moves the controls with the same limits a pilot
  has: stick force, stall, load. It compares the wanted with the measured angular acceleration, so it
  needs no trim tables and copes with damage.
- Direct control of the surfaces remains as an option.
- Bots use the same commands and the same instructor.

## Consequences

- Performance is a result, not an input. Flight tests against period documents guard it.
- A new aircraft needs dimensions, masses, engine ratings and a check against its test figures.
