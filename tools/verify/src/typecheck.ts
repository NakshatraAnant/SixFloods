import { existsSync } from 'node:fs';
import { report, run } from './run.ts';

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

const outcomes = await Promise.all(
  PROJECTS.filter((project) => existsSync(`${project}/tsconfig.json`)).map((project) => run(project, `npx tsc -p ${project}`)),
);
for (const outcome of outcomes) report(outcome);
process.exitCode = outcomes.every((outcome) => outcome.ok) ? 0 : 1;
