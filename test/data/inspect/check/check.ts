// Retries jobs until they work
import { readFile } from 'node:fs/promises';

export interface Job {
  readonly id: string;
  attempts: number;
}

type Handler = (job: Job) => Promise<boolean>;

enum State { Waiting, Done }

const MAX_ATTEMPTS = 3;
const handlers = new Map<string, Handler>();

/** Waits before the next try. */
const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export class Queue {
  private jobs: Job[] = [];
  static empty(): Queue { return new Queue(); }

  add(job: Job, ...others: Job[]): number {
    this.jobs.push(job, ...others); // newest last
    return this.jobs.length;
  }

  async run(logger?: Console): Promise<State> {
    while (this.jobs.length > 0) {
      const next = this.jobs.shift();
      if (!next) break;
      try {
        const done = await handlers.get(next.id)?.(next);
        if (!done && next.attempts < MAX_ATTEMPTS) this.jobs.push(next);
        else logger?.info(`job ${next.id} is done`);
      } catch (error) {
        if (error instanceof TypeError) throw error;
        console.warn("failed", error);
      } finally {
        await pause(0.5 * 1e3);
      }
    }
    return State.Done;
  }
}

async function main(path: string): Promise<void> {
  const text = await readFile(path, 'utf8');
  const queue = Queue.empty();
  for (const [index, name] of text.split('\n').entries()) {
    switch (name) {
      case 'none': continue;
      default: queue.add({ id: name, attempts: index % 2 });
    }
  }
  let state = await queue.run();
  console.log(state === State.Done ? 'finished' : `stopped`);
}

main('jobs.txt').catch(console.error);
