import { AIRCRAFT, AIRCRAFT_IDS, type AircraftId } from '@df3d/aircraft';
import { bestTurn, checkReference, rollRate } from './flight-tests.ts';

/**
 *   node packages/headless/src/cli.ts flight [aircraft …]   flight tests against the references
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
  }
}

if (command === 'flight') {
  const unknown = args.filter((a) => !(a in AIRCRAFT));
  if (unknown.length > 0) throw new Error(`unknown aircraft: ${unknown.join(', ')}`);
  flight(args.length > 0 ? (args as AircraftId[]) : AIRCRAFT_IDS);
} else {
  console.error('usage: cli.ts flight [aircraft …]');
  process.exitCode = 1;
}
