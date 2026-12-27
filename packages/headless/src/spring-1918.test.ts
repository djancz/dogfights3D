import { AIRCRAFT, type AircraftId } from '@df3d/aircraft';
import { behind, fateOf, MISSIONS, MissionRun } from '@df3d/campaign';
import { rotate, vec } from '@df3d/shared';
import { World, type Entry, type Plane } from '@df3d/sim';
import { describe, expect, it } from 'vitest';
import { loadLand } from './land.ts';

/** What is special about the battles of 1918: no parachutes, balloons, gunners in the open. */
const land = await loadLand('somme');
const mission = (id: string) => MISSIONS.find((m) => m.id === id)!;

function start(id: string, level: 0 | 1 | 2): { run: MissionRun; world: World } {
  const run = new MissionRun(mission(id), { level, start: 'air', seed: 1 });
  const world = new World({ seed: 1, ground: land, ...run.setup(land) });
  while (run.stage === 'opening' && world.time < 60) {
    world.step();
    run.watch(world);
  }
  return { run, world };
}

/** Looks at the battle again without letting much time pass. */
function look(run: MissionRun, world: World): void {
  for (let i = 0; i < 12; i++) {
    world.step();
    run.watch(world);
  }
}

const state = (run: MissionRun, id: string) => run.goals.find((g) => g.goal.id === id)!;

describe('missions of 1918', () => {
  it('count a balloon that somebody has torn off its cable', () => {
    const { run, world } = start('sausages', 1);
    world.things.find((t) => t.group === 'balloon axis 2')!.status = 'away';
    look(run, world);
    expect(state(run, 'north').state).toBe('done');
    expect(state(run, 'south').state).toBe('open');
  });

  it('are won when the last raider turns home as the last one needed falls', () => {
    const { run, world } = start('cappy', 2);
    const raiders = world.planes.filter((p) => p.group === 'raiders');
    expect(raiders).toHaveLength(3);
    raiders.forEach((p, i) => {
      if (i < 2) {
        p.status = 'falling';
        p.lost = true;
      } else p.mind!.mode = 'home';
    });
    look(run, world);
    expect(state(run, 'raiders').state).toBe('done');
  });

  it('are lost when they turn home before that', () => {
    const { run, world } = start('cappy', 2);
    for (const p of world.planes) if (p.group === 'raiders') p.mind!.mode = 'home';
    look(run, world);
    expect(state(run, 'raiders').state).toBe('lost');
  });

  it.each([
    ['morlancourt', 'circus'],
    ['circus', 'fight'],
  ])('%s: the leader of a flight counts like the others', (id, goal) => {
    const { run, world } = start(id, 1);
    const ace = world.planes.find((p) => p.group === 'ace')!;
    ace.status = 'falling';
    ace.lost = true;
    look(run, world);
    expect(state(run, goal)).toMatchObject({ state: 'done', now: 1 });
    expect(state(run, 'ace').state).toBe('done');
  });
});

function alone(type: AircraftId, x: number, z: number, high: number, seed: number): World {
  return new World({
    seed,
    ground: land,
    things: [],
    entries: [
      {
        side: AIRCRAFT[type].side,
        type,
        pilot: 'bot',
        skill: 0.4,
        position: vec(x, land.height(x, z) + high, z),
        heading: seed,
        speed: 42,
        route: [vec(0, 900, 0)],
      },
    ],
  });
}

describe('pilots without a parachute', () => {
  it('glide down to a meadow when the engine has stopped', () => {
    let alive = 0;
    const count = 12;
    for (let i = 0; i < count; i++) {
      const far = 2000 + i * 700;
      const world = alone('camel', Math.sin(i * 2.4) * far, Math.cos(i * 2.4) * far, 420, i + 1);
      const p = world.planes[0]!;
      p.flight.fuel = 0;
      while (world.time < 300 && p.status === 'flying') world.step();
      // Lost it is in any case, but only a wood or a village costs the pilot his life.
      expect(p.lost).toBe(true);
      if (p.status === 'down') {
        alive++;
        expect(['rescued', 'captured']).toContain(fateOf(p, land));
      } else expect(land.isBlocked(p.flight.position.x, p.flight.position.z)).toBe(true);
    }
    expect(alive).toBeGreaterThanOrEqual(count / 2);
  });

  it('turn back in a flat circle, not through a dive', () => {
    for (let i = 0; i < 8; i++) {
      // Over the own strip and away from it: home lies behind.
      const f = land.fields.find((o) => o.side === 'allies')!;
      const world = alone('re8', f.x + i * 40, f.z + 300, 1500, i + 1);
      const p = world.planes[0]!;
      p.flight.fuel = 0;
      let fastest = 0;
      while (world.time < 60 && p.status === 'flying') {
        world.step();
        const { x, y, z } = p.flight.velocity;
        fastest = Math.max(fastest, Math.hypot(x, y, z));
      }
      expect(p.flight.health).toMatchObject({ tailplane: 1, leftWing: 1, rightWing: 1 });
      expect(fastest).toBeLessThan(58);
    }
  });

  it('are out of the battle in a meadow, players as well', () => {
    const world = alone('camel', 3000, 2000, 60, 3);
    const p = world.planes[0]!;
    p.flight.fuel = 0;
    while (world.time < 120 && !(p.grounded && p.still > 0)) world.step();
    expect(p.status).toBe('flying');
    world.handOver(p, 'player');
    while (world.time < 150 && p.status === 'flying') world.step();
    expect(p).toMatchObject({ status: 'down', lost: true });
  });

  it('are not rescued while they still fall', () => {
    const p = alone('camel', 0, 0, 800, 1).planes[0]!;
    p.status = 'falling';
    p.lost = true;
    expect(fateOf(p, land)).toBe('killed');
    // A Fokker pilot may still jump.
    const q = alone('dr1', 0, 0, 800, 1).planes[0]!;
    q.status = 'falling';
    q.lost = true;
    expect(fateOf(q, land)).not.toBe('killed');
  });
});

it('the trenches decide who is rescued and who is taken prisoner', () => {
  for (const south of [-8000, 0, 6000])
    for (const back of [400, 3000, 5000]) {
      const own = behind('allies', south, back);
      const theirs = behind('axis', south, back);
      const fates = (['camel', 'dr1'] as const).map((type) =>
        [own, theirs].map(({ x, z }) => {
          const p = alone(type, x, z, 1, 1).planes[0]!;
          Object.assign(p, { status: 'down', lost: true });
          return fateOf(p, land);
        }),
      );
      expect(fates).toEqual([
        ['rescued', 'captured'],
        ['captured', 'rescued'],
      ]);
    }
});

it('an Albatros is through with its take-off after a while', () => {
  const field = land.fields.find((f) => f.name === 'Cappy')!;
  const world = new World({
    seed: 5,
    ground: land,
    entries: [0, 1].map((slot) => ({
      ...{ side: 'axis', type: 'albatros5a', pilot: 'bot', heading: 0, speed: 0 },
      position: vec(),
      parked: { field: field.name, slot },
      route: [vec(field.x - 6000, 2000, field.z)],
    })),
  });
  while (world.time < 120) world.step();
  expect(world.planes.map((p) => [p.status, p.mind!.task])).toEqual([
    ['flying', null],
    ['flying', null],
  ]);
});

describe('observers of two-seaters', () => {
  /** Shots of the observer at an enemy who stays at this place, in axes of the two-seater. */
  function shotsAt(type: AircraftId, x: number, y: number, z: number): number {
    const entry = (e: Partial<Entry> & Pick<Entry, 'side' | 'type'>): Entry => ({
      pilot: 'bot',
      skill: 0.9,
      position: vec(0, 1500, 0),
      heading: 0,
      speed: 40,
      route: [vec(0, 1500, -20_000)],
      ...e,
    });
    const { side } = AIRCRAFT[type];
    const enemy: AircraftId = side === 'allies' ? 'albatros5a' : 'camel';
    const world = new World({
      seed: 4,
      ground: land,
      things: [],
      entries: [
        entry({ side, type }),
        entry({
          side: AIRCRAFT[enemy].side,
          type: enemy,
          pilot: 'player',
          position: vec(x, 1500 + y, z),
        }),
      ],
    });
    const [own, other] = world.planes as [Plane, Plane];
    const before = own.rounds.at(-1)!;
    while (world.time < 8) {
      const at = rotate(vec(), own.flight.attitude, vec(x, y, z));
      Object.assign(other.flight.position, {
        x: own.flight.position.x + at.x,
        y: own.flight.position.y + at.y,
        z: own.flight.position.z + at.z,
      });
      Object.assign(other.flight.velocity, own.flight.velocity);
      world.step();
    }
    return before - own.rounds.at(-1)!;
  }

  it.each(['re8', 'dfw5'] as const)('the one of the %s covers what is above', (type) => {
    expect(shotsAt(type, 0, 50, 150)).toBeGreaterThan(10);
    expect(shotsAt(type, 90, 0, 90)).toBeGreaterThan(10);
  });

  it.each(['re8', 'dfw5'] as const)('the one of the %s spares his own hull', (type) => {
    expect(shotsAt(type, 0, -60, 150)).toBe(0);
  });
});
