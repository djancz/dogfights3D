import { parentPort, workerData } from 'node:worker_threads';
import { mapOfMatch } from '@df3d/match';
import { loadLand } from './land.ts';
import { playMatch, type MatchTask } from './match.ts';

const { setup, seeds } = workerData as MatchTask;
const land = await loadLand(mapOfMatch(setup));
parentPort!.postMessage(seeds.map((seed) => playMatch(setup, seed, land)));
