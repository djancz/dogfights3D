import { parentPort, workerData } from 'node:worker_threads';
import { loadDover } from './dover.ts';
import { flyNet, type NetTask } from './net.ts';

const tasks = workerData as NetTask[];
const land = await loadDover();
parentPort!.postMessage(tasks.map((task) => flyNet(task, land)));
