import { parentPort, workerData } from 'node:worker_threads';
import { duel, type Task } from './duel.ts';

const { a, b, seeds, limit } = workerData as Task;
parentPort!.postMessage(seeds.map((seed) => duel(a, b, seed, limit)));
