import { existsSync } from 'node:fs';
import { report, runAll } from './run.ts';

const PROJECTS = [
  'packages/data',
  'packages/engine',
  'packages/bots',
  'packages/ui',
  'packages/online',
  'packages/records',
  'apps/web',
  'apps/server',
  'tools',
  'tests',
];

const AT_ONCE = 3;

const outcomes = await runAll(
  PROJECTS.filter((project) => existsSync(`${project}/tsconfig.json`)).map((project) => ({
    name: project,
    command: `npx tsc -p ${project}`,
  })),
  AT_ONCE,
);
for (const outcome of outcomes) report(outcome);
process.exitCode = outcomes.every((outcome) => outcome.ok) ? 0 : 1;
