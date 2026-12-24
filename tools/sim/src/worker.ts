import { parentPort, workerData } from 'node:worker_threads';
import { playRange, type Job, type Task } from './simulate.ts';

const jobs = workerData as Job[];

parentPort?.on('message', (task: Task) => {
  parentPort?.postMessage({ task, tally: playRange(jobs[task.job]!, task.from, task.to) });
});
