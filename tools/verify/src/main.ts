import { rmSync } from 'node:fs';
import { createServer } from 'node:net';
import { type Outcome, report, run, type Task } from './run.ts';

/** `npm run verify`: every check, one after another. */
const STORAGE = '.cache/verify';

/** A port that nothing else uses, so that a game you have running is left alone. */
function freePort(from: number): Promise<number> {
  return new Promise((resolve) => {
    const probe = createServer();
    probe.once('error', () => resolve(freePort(from + 1)));
    probe.listen(from, () => probe.close(() => resolve(from)));
  });
}

rmSync(STORAGE, { recursive: true, force: true });
const TASKS: Task[] = [
  { name: 'Types', command: 'npm run typecheck' },
  { name: 'Lint', command: 'npm run lint' },
  { name: 'Unit tests: every rule, bot, room and record', command: 'npx vitest run tests/unit --maxWorkers=50%' },
  { name: 'Finance plan against the figures in the brief', command: 'npx vitest run tests/unit/finance.test.ts' },
  { name: 'Property tests: over 2,000 random games', command: 'npx vitest run tests/property --maxWorkers=50%' },
  { name: 'Simulator: 2,000 games add up', command: 'npx tsx tools/verify/src/simulator.ts' },
  { name: 'Print kit: card counts, page sizes, card backs, text that fits', command: 'npx tsx tools/verify/src/printKit.ts' },
  {
    name: 'Browser tests',
    command: 'npx playwright test',
    env: { FRESH_SERVER: '1', TEST_PORT: String(await freePort(4650)), TEST_STORAGE: STORAGE },
    live: true,
  },
];

console.log(`Running ${TASKS.length} checks. This takes several minutes.\n`);
const outcomes: Outcome[] = [];
for (const task of TASKS) {
  if (task.live) console.log(`\n${task.name}, one by one:`);
  const outcome = await run(task);
  outcomes.push(outcome);
  // What was shown while it ran need not be shown again.
  report(task.live ? { ...outcome, output: '' } : outcome);
}

const failed = outcomes.filter((outcome) => !outcome.ok);
const minutes = outcomes.reduce((sum, outcome) => sum + outcome.seconds, 0) / 60;
console.log(
  failed.length === 0
    ? `\nAll ${outcomes.length} checks passed, in ${minutes.toFixed(1)} minutes.`
    : `\n${failed.length} of ${outcomes.length} checks failed: ${failed.map((outcome) => outcome.name).join('; ')}`,
);
process.exitCode = failed.length === 0 ? 0 : 1;
