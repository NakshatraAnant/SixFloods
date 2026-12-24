import { resolve } from 'node:path';
import { RULES } from '@game/data';
import { checkFiles } from './check.ts';
import { makeFiles } from './make.ts';

/** `npm run print`, or `npm run print -- 03 06` for some of the files. */
const only = process.argv.slice(2).filter((word) => /^\d\d$/.test(word));
console.log('Making the print kit. This takes about a minute.');
const made = await makeFiles(resolve('output/print'), RULES, only, ({ file }) => console.log(`  output/print/${file.name}`));
console.log('Checking card counts, page sizes, card backs and text that does not fit.');
const problems = await checkFiles(made, RULES);
for (const problem of problems) console.log(`  ${problem}`);
if (problems.length > 0) process.exitCode = 1;
else console.log('All checks passed. Print at 100 percent, and measure the bar on the first page.');
