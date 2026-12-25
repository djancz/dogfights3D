import { parentPort, workerData } from 'node:worker_threads';
import { mapOf } from '@df3d/campaign';
import { loadLand } from './land.ts';
import { playMatch, type MatchTask } from './match.ts';

const { setup, seeds } = workerData as MatchTask;
const land = await loadLand(mapOf(setup.year));
parentPort!.postMessage(seeds.map((seed) => playMatch(setup, seed, land)));
