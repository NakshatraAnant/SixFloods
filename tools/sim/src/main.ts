import { mkdirSync, writeFileSync } from 'node:fs';
import { RULES, type Rules } from '@game/data';
import { createGame } from '@game/engine';
import { HELP, listConstants, readOptions, TypedWrong, type Options } from './options.ts';
import { renderReport } from './page.ts';
import { summary, type Report } from './Report.tsx';
import { simulate, type Job } from './simulate.ts';
import { mean } from './stats.ts';

const OUTPUT = 'output';

async function main(): Promise<void> {
  const request = readOptions(process.argv.slice(2));
  if (request.kind === 'help') return console.log(HELP);
  if (request.kind === 'list') {
    console.log(`Every number in rules version ${RULES.version}. Change one with --set name=value\n`);
    for (const [name, value] of listConstants(RULES)) console.log(`  ${name.padEnd(30)} ${value}`);
    return;
  }

  const { options } = request;
  const jobs = plan(options);
  const games = jobs.reduce((sum, job) => sum + job.job.games, 0);
  console.log(`Playing ${games.toLocaleString('en-GB')} simulated games...`);
  const started = Date.now();
  const tallies = await simulate(
    jobs.map(({ job }) => job),
    { threads: options.threads, onProgress: showProgress },
  );
  const seconds = (Date.now() - started) / 1000;
  const found = (part: string, players: number) => {
    const index = jobs.findIndex((entry) => entry.part === part && entry.job.players === players);
    return index < 0 ? null : tallies[index]!;
  };

  const report: Report = {
    kind: 'simulated',
    version: options.rules.version,
    made: new Date().toISOString(),
    command: `npm run sim -- ${process.argv.slice(2).join(' ')}`.replace(/ -- $/, ''),
    games: options.games,
    seed: options.seed,
    bots: options.bots,
    difficulty: options.difficulty,
    mode: options.firstFlood ? 'First Flood, the learning game' : 'The full game',
    guildRefill: options.rules.guildRefill,
    twoActions: options.twoActions,
    changes: options.changes,
    sections: options.players.map((players) => ({
      players,
      worksRounds: worksRounds(options, players),
      now: found('now', players)!,
      before: found('before', players),
      noFreeLevee: found('noFreeLevee', players),
    })),
    skill: jobs.flatMap(({ part, job }, index) =>
      part === 'skill' ? [{ name: job.name, players: job.players, games: job.games, meanScore: mean(tallies[index]!.scores) }] : [],
    ),
  };

  const name = `${OUTPUT}/balance-${options.rules.version}${options.twoActions ? '-two-actions' : ''}${options.firstFlood ? '-first-flood' : ''}`;
  mkdirSync(OUTPUT, { recursive: true });
  writeFileSync(`${name}.json`, `${JSON.stringify(report, null, 1)}\n`);
  writeFileSync(`${name}.html`, renderReport(report));

  console.log(`\n\n${summary(report)}\n`);
  console.log(`These games were simulated. No human played them. ${seconds.toFixed(0)} seconds.`);
  console.log(`Report:  ${name}.html`);
  console.log(`Numbers: ${name}.json`);
}

function worksRounds(options: Options, players: number): number {
  const names = Array.from({ length: players }, (_, i) => ({ name: `Seat ${i + 1}` }));
  return createGame({ players: names, rules: options.rules, shortWorks: options.shortWorks }, 'rounds').config.worksRounds;
}

interface Planned {
  part: 'now' | 'before' | 'noFreeLevee' | 'skill';
  job: Job;
}

/** Fewer games are enough for the extra runs, which only show large effects. */
const PROBE_SHARE = 0.1;

function plan(options: Options): Planned[] {
  const job = (players: number, rules: Rules, extra: Partial<Job> = {}): Job => ({
    name: '',
    players,
    games: options.games,
    rules,
    mode: options.firstFlood ? 'first-flood' : 'full',
    shortWorks: options.shortWorks,
    bots: options.bots,
    difficulty: options.difficulty,
    seed: options.seed,
    ...extra,
  });
  const jobs: Planned[] = [];
  for (const players of options.players) {
    jobs.push({ part: 'now', job: job(players, options.rules) });
    if (options.baseline) jobs.push({ part: 'before', job: job(players, options.baseline) });
    if (options.twoActions && !options.baseline) {
      const games = Math.max(1, Math.round(options.games * PROBE_SHARE * 3));
      jobs.push({ part: 'noFreeLevee', job: job(players, { ...options.rules, varrunFreeLevees: 0 }, { games }) });
    }
  }
  if (options.twoActions && !options.baseline) {
    const players = options.players.includes(6) ? 6 : options.players[0]!;
    const games = Math.max(1, Math.round(options.games * PROBE_SHARE));
    const skill = (name: string, extra: Partial<Job>) =>
      jobs.push({ part: 'skill', job: job(players, options.rules, { name, games, ...extra }) });
    skill('Players who act at random', { bots: 'random' });
    skill('Easy bots', { difficulty: 'easy' });
    skill('Normal bots', { difficulty: 'normal' });
    skill('Hard bots', { difficulty: 'hard' });
  }
  return jobs;
}

let shown = -1;
function showProgress(done: number, all: number): void {
  const percent = Math.floor((100 * done) / all);
  if (percent === shown || !process.stdout.isTTY) return;
  shown = percent;
  process.stdout.write(`\r  ${percent}%`);
}

try {
  await main();
} catch (error) {
  if (!(error instanceof TypedWrong)) throw error;
  console.error(error.message);
  process.exitCode = 1;
}
