import { parentPort, workerData } from 'node:worker_threads';
import { mapOf } from '@df3d/campaign';
import { loadLand } from './land.ts';
import { flyNet, type NetTask } from './net.ts';

const tasks = workerData as NetTask[];
const reports = [];
for (const task of tasks) reports.push(flyNet(task, await loadLand(mapOf(task.setup.year))));
parentPort!.postMessage(reports);
