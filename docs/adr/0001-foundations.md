# 1. Browser, TypeScript, Three.js on WebGL 2

Status: accepted, 2026-12-24

## Context

The game should open from a link, look far better than its 2D predecessor and later be played online.

## Decision

- TypeScript in the whole repository, one pnpm workspace, packages used from source.
- The simulation is a package without any browser API, so that the same code runs in the page, in
  tests and later on the server.
- Three.js with its WebGL 2 renderer. The library for volumetric clouds, `@takram/three-clouds`,
  does not support WebGPU yet, and on Linux browsers enable WebGPU only for some graphics cards.
- React draws menus and slowly changing parts of the display only.

## Consequences

- `three` stays below 0.188 until `postprocessing` supports it, TypeScript below 6.1 until
  `typescript-eslint` does.
- Moving to WebGPU later means rewriting the custom shaders; they are kept in `apps/web`.
