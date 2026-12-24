import { parentPort, workerData } from 'node:worker_threads';
import { loadDover } from './dover.ts';
import { flyMission, type MissionTask } from './mission.ts';

const task = workerData as MissionTask;
const land = await loadDover();
parentPort!.postMessage(task.seeds.map((seed) => flyMission(task, seed, land)));
