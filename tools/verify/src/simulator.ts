import { RULES } from '@game/data';
import { problemsWith } from '../../sim/src/sanity.ts';
import { type Job, simulate } from '../../sim/src/simulate.ts';

/** Plays 2,000 games with computer players, at every size of table, and checks that everything adds up. */
const GAMES = 2000;
const SIZES = [4, 5, 6, 7, 8];
const THREADS = 4;

const jobs = SIZES.map(
  (players): Job => ({
    name: '',
    players,
    games: GAMES / SIZES.length,
    rules: RULES,
    mode: 'full',
    shortWorks: undefined,
    bots: 'mix',
    difficulty: 'normal',
    seed: 'verify',
  }),
);
const tallies = await simulate(jobs, { threads: THREADS });
const problems = tallies.flatMap((tally, i) =>
  problemsWith(tally, jobs[i]!.games, RULES.floods).map((words) => `${jobs[i]!.players} players: ${words}`),
);
for (const problem of problems) console.log(problem);
if (problems.length > 0) process.exitCode = 1;
