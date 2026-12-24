import { Worker } from 'node:worker_threads';

/** Shares work between a few threads; the result does not depend on how many there are. */
export async function inThreads<Task, Result>(
  script: string,
  seeds: readonly number[],
  task: (part: number[]) => Task,
): Promise<Result[]> {
  const threads = Math.min(4, seeds.length);
  const parts = await Promise.all(
    Array.from(
      { length: threads },
      (_, k) =>
        new Promise<Result[]>((resolve, reject) => {
          const worker = new Worker(new URL(script, import.meta.url), {
            workerData: task(seeds.filter((_, i) => i % threads === k)),
            execArgv: [],
          });
          worker.once('message', resolve);
          worker.once('error', reject);
        }),
    ),
  );
  return parts.flat();
}
