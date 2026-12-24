import { AIRCRAFT, AIRCRAFT_IDS, type AircraftId } from '@df3d/aircraft';
import { tally, type Team } from './duel.ts';
import { LEVEL_GROUND } from '@df3d/world';
import { landing, takeOff } from './field-tests.ts';
import { bestTurn, checkReference, rollRate } from './flight-tests.ts';

/**
 *   node packages/headless/src/cli.ts flight [aircraft …]   flight tests against the references
 *   node packages/headless/src/cli.ts duel 4xspitfire1a@0.5 4xbf109e4@0.5+800 [battles] [first seed]
 */
const [command, ...args] = process.argv.slice(2);

function flight(ids: AircraftId[]): void {
  for (const id of ids) {
    const spec = AIRCRAFT[id];
    console.log(`\n${spec.name}`);
    for (const reference of spec.references) {
      const c = checkReference(id, reference);
      const unit = { turnTime: 's', turnRadius: 'm' }[reference.kind as string] ?? 'm/s';
      console.log(
        `  ${c.ok ? 'ok  ' : 'MISS'} ${reference.kind.padEnd(8)} ${reference.altitude.toFixed(0).padStart(5)} m  ` +
          `${c.measured.toFixed(1).padStart(6)} ${unit}  reference ${reference.value.toFixed(1)}  ` +
          `${c.error >= 0 ? '+' : ''}${(c.error * 100).toFixed(1)} %`,
      );
    }
    const turn = bestTurn(id, 3658);
    console.log(
      `       turn at 3658 m: radius ${turn.radius.toFixed(0)} m, ${turn.speed.toFixed(0)} m/s, ${turn.load.toFixed(2)} g`,
    );
    const rolls = [60, 80, 100, 130, 160, 179].map(
      (v) => `${(v * 3.6).toFixed(0)}: ${((rollRate(id, v) * 180) / Math.PI).toFixed(0)}`,
    );
    console.log(`       roll (km/h: °/s) ${rolls.join('  ')}`);
    const off = takeOff(id, LEVEL_GROUND);
    const on = landing(id, LEVEL_GROUND);
    console.log(
      `       take-off run ${off.run.toFixed(0)} m, off the ground at ${(off.speed * 3.6).toFixed(0)} km/h\n` +
        `       landing at ${(on.speed * 3.6).toFixed(0)} km/h, rolls ${(on.stopped - on.touched).toFixed(0)} m`,
    );
  }
}

/** `4xspitfire1a@0.5+800` = four Spitfires with skill 0.5, starting 800 m above the others. */
function team(text: string | undefined): Team {
  const m = /^(\d+)x(\w+)@([\d.]+)(?:\+(\d+))?$/.exec(text ?? '');
  if (!m || !(m[2]! in AIRCRAFT)) throw new Error(`not a team: ${text}`);
  return {
    count: Number(m[1]),
    type: m[2] as AircraftId,
    skill: Number(m[3]),
    above: Number(m[4] ?? 0),
  };
}

if (command === 'duel') {
  const [a, b, battles = '10', first = '1'] = args;
  const r = await tally(team(a), team(b), Number(battles), Number(first));
  console.log(
    `${a}: ${r.a} won   ${b}: ${r.b} won   undecided: ${r.draw}\n` +
      `mean ${r.seconds.toFixed(0)} s, ${(r.accuracy * 100).toFixed(1)} % of the shots hit`,
  );
  for (const [k, n] of Object.entries(r.causes).sort()) console.log(`  ${k}: ${n}`);
} else if (command === 'flight') {
  const unknown = args.filter((a) => !(a in AIRCRAFT));
  if (unknown.length > 0) throw new Error(`unknown aircraft: ${unknown.join(', ')}`);
  flight(args.length > 0 ? (args as AircraftId[]) : AIRCRAFT_IDS);
} else {
  console.error('usage: cli.ts flight [aircraft …] | duel <team> <team> [battles] [first seed]');
  process.exitCode = 1;
}
