# 7. An explosion that takes its time

Status: accepted, 2026-12-28

## Context

Every other explosion of the game happens in one step: whatever is within its radius is hurt, and it is over. For a
nuclear bomb that would be wrong by minutes. The wave of 50 megatons needs more than five minutes to reach the bomber
that dropped it, and whether the crew comes home depends on how far it gets in that time. The cloud is higher than all
of the weather, the flash brighter than the sun, and both have to be drawn on a phone as well.

## Decision

- A `Burst` is a thing of the simulation that lives on: `battle/nuke.ts` holds the laws as plain functions of power,
  distance and height, `battle/bursts.ts` lets the wave run and strikes everybody in the step in which it arrives.
  No random numbers decide about a distance or a time, so a battle repeats exactly.
- The laws are published ones and are compared with worked examples of the handbook in tests, not tuned by eye.
- The power is a number of the bomb that falls, not a kind of its own. The data of an aircraft lists the nuclear bombs it
  was really made to carry, the data of a bomb the powers it could be set to. A wish for anything else is put right when
  the aircraft enters the battle.
- One bomb at a time. Whoever drops one has to think of the way out, and `battle/warning.ts` works that out in advance
  from the same laws: seconds to the explosion, distance at the flash, distance at the wave.
- The target of the missions is an empty test range. No mission has a town as its target.
- Fallout, the pulse that kills radios, and what happens to people are left out. The page says so in the documents
  rather than pretending that a game could show it.
- The picture follows from power and age alone (`effects/mushroom.ts`), so it is the same for everybody and needs no
  state. The cloud is one closed skin whose folds are worked out by the graphics card, not a heap of transparent
  pictures: its cost does not grow with its size, and the levels of quality differ only in how finely it is divided.
- The flash is drawn over the finished picture. A setting dims it for people whose eyes do not bear it.

## Consequences

- Ground and wave remember four explosions at a time in the picture; the simulation remembers all.
- A single skin looks solid from close by. That is the price for a cloud of 60 kilometres on a phone.
- Online the founder decides: nothing, which is the default, bombs up to 50 kilotons, or everything there was. A team has two
  for the whole battle, somebody who fights for himself has one. Bots never drop any, and whoever kills his own people loses
  points. Megatons are left to the maps with room to get away, the full 100 to Novaya Zemlya.
- The rules are read on the server from the same data, so a changed client gets nothing that was not offered. It learns what hangs
  below an enemy, which anybody could see, but not how it is set.
- The server says when a bomb goes off. A client is told of every explosion at once and then every second, and lets the wave
  run on by itself in between; so somebody who joins in the middle of it sees the same cloud as the others.
- Nobody starts where a wave would catch him, and nobody leaves the battle from under his own bomb.
- An aircraft of the other side that was not warned is hurt as well. That is how it is meant.
