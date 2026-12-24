import { availableParallelism } from 'node:os';
import { Worker } from 'node:worker_threads';
import { HOUSE_IDS, type Rules } from '@game/data';
import { STYLES, type Difficulty, type Style } from '@game/bots';
import { nextInt, seedRng, shuffle, type GameMode } from '@game/engine';
import { playGame } from './play.ts';
import { addGame, addTallies, emptyTally, takeNotes, type Tally } from './tally.ts';

/** One batch of games that share everything except the shuffle. */
export interface Job {
  name: string;
  players: number;
  games: number;
  rules: Rules;
  mode: GameMode;
  shortWorks: boolean | undefined;
  /** 'mix' gives each seat a character at random. */
  bots: Style | 'mix';
  difficulty: Difficulty;
  seed: string;
}

export interface Task {
  job: number;
  from: number;
  to: number;
}

/** Plays games `from` to `to` of a job. Game 17 is the same game however the work is shared out. */
export function playRange(job: Job, from: number, to: number): Tally {
  const tally = emptyTally(job.players);
  for (let game = from; game < to; game++) {
    // The rules are left out of the seed, so a changed rule is tested on the same shuffles.
    const seed = `${job.seed}-${job.players}-${game}`;
    const rng = seedRng(`seats-${seed}`);
    const houses = shuffle(rng, [...HOUSE_IDS]);
    const styles = Array.from({ length: job.players }, () => (job.bots === 'mix' ? STYLES[nextInt(rng, STYLES.length)]! : job.bots));
    const { notes, watch } = takeNotes();
    const finished = playGame(
      {
        seats: styles.map((style, seat) => ({ house: houses[seat], style, difficulty: job.difficulty })),
        rules: job.rules,
        mode: job.mode,
        shortWorks: job.shortWorks,
        seed,
      },
      watch,
    );
    addGame(tally, finished, styles, notes);
  }
  return tally;
}

/** Small enough that a slow core never holds up the end by much. */
const GAMES_PER_TASK = 40;

export function defaultThreads(): number {
  return Math.max(1, availableParallelism() - 1);
}

/** Plays every job on worker threads and returns one tally for each. */
export async function simulate(
  jobs: Job[],
  options: { threads?: number; onProgress?: (done: number, all: number) => void } = {},
): Promise<Tally[]> {
  const tasks: Task[] = jobs.flatMap((job, index) => {
    const parts: Task[] = [];
    for (let from = 0; from < job.games; from += GAMES_PER_TASK) {
      parts.push({ job: index, from, to: Math.min(job.games, from + GAMES_PER_TASK) });
    }
    return parts;
  });
  const all = jobs.reduce((sum, job) => sum + job.games, 0);
  const tallies = jobs.map((job) => emptyTally(job.players));
  let next = 0;
  let done = 0;

  const runWorker = () =>
    new Promise<void>((resolve, reject) => {
      const worker = new Worker(new URL('./worker.ts', import.meta.url), { workerData: jobs });
      const give = () => {
        const task = tasks[next++];
        if (task) worker.postMessage(task);
        else worker.terminate().then(() => resolve(), reject);
      };
      worker.on('message', (reply: { task: Task; tally: Tally }) => {
        tallies[reply.task.job] = addTallies(tallies[reply.task.job]!, reply.tally);
        done += reply.task.to - reply.task.from;
        options.onProgress?.(done, all);
        give();
      });
      worker.on('error', reject);
      give();
    });

  const threads = Math.min(options.threads ?? defaultThreads(), tasks.length);
  await Promise.all(Array.from({ length: threads }, runWorker));
  return tallies;
}
