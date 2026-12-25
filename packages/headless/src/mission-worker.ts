import { parentPort, workerData } from 'node:worker_threads';
import { landOfMission, MISSIONS } from '@df3d/campaign';
import { loadLand } from './land.ts';
import { flyMission, type MissionTask } from './mission.ts';

const task = workerData as MissionTask;
const land = await loadLand(landOfMission(MISSIONS[task.number - 1]!));
parentPort!.postMessage(task.seeds.map((seed) => flyMission(task, seed, land)));
