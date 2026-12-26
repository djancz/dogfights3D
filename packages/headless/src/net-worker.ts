import { parentPort, workerData } from 'node:worker_threads';
import { mapOfMatch } from '@df3d/match';
import { loadLand } from './land.ts';
import { flyNet, type NetTask } from './net.ts';

const tasks = workerData as NetTask[];
const reports = [];
for (const task of tasks) reports.push(flyNet(task, await loadLand(mapOfMatch(task.setup))));
parentPort!.postMessage(reports);
