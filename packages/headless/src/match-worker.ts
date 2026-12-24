import { parentPort, workerData } from 'node:worker_threads';
import { loadDover } from './dover.ts';
import { playMatch, type MatchTask } from './match.ts';

const { setup, seeds } = workerData as MatchTask;
const land = await loadDover();
parentPort!.postMessage(seeds.map((seed) => playMatch(setup, seed, land)));
