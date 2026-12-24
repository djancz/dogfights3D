# 3. Own atmosphere and clouds, one cloud map for everybody

Status: accepted, 2026-12-24

## Context

Clouds are part of the battle: they hide aircraft from players and bots. The picture has to agree
with what bots see, and a low quality level must not see through a cloud that hides somebody at a
high level.

`@takram/three-clouds` and `@takram/three-atmosphere` draw excellent skies. They work in coordinates
of the whole Earth, load or compute about 25 MB of tables, need `postprocessing`, and the shape of
their clouds lives in shaders only.

## Decision

- `CloudField` in `packages/world` is a seeded map of cloud heights. Bots ask it for lines of sight;
  the client gives the same map to the graphics card. Quality levels change the number of steps and
  the resolution, never the shapes.
- The atmosphere follows Hillaire (2020): two small tables worked out on the processor when the
  weather changes, a small picture of the sky and a coarse volume of haze on the graphics card.
  Every material reads the haze from that volume.
- The clouds are marched at reduced resolution after land and sea have been drawn and before the
  aircraft. An aircraft behind a cloud is faded by the line of sight from the cloud field.
- Depth is reversed where the browser offers `EXT_clip_control`, logarithmic elsewhere, so that a
  cockpit and a horizon 200 km away fit into one picture.

## Consequences

- No extra libraries for sky, clouds and film effects.
- The profile of a cloud exists twice, in `cloudProfile` and in the shader; both must change
  together.
- Smoke inside a cloud is drawn in front of it.
