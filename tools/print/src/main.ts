import { existsSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { KIT, RULES } from '@game/data';
import { checkFiles } from './check.ts';
import { makeFiles } from './make.ts';
import { openPdf } from './pictures.ts';

/** `npm run print`, or `npm run print -- 03 06` for some of the files. */
const only = process.argv.slice(2).filter((word) => /^\d\d$/.test(word));
console.log('Making the print kit. This takes about a minute.');
const folder = resolve('output/print');
const made = await makeFiles(folder, RULES, only, ({ file }) => console.log(`  output/print/${file.name}`));
// The web site says how many sheets each file needs.
const sheets: Record<string, number> = {};
for (const { name } of KIT) {
  if (!existsSync(join(folder, name))) continue;
  const pdf = await openPdf(join(folder, name));
  sheets[name] = pdf.numPages;
  await pdf.loadingTask.destroy();
}
writeFileSync(join(folder, 'pages.json'), `${JSON.stringify(sheets, null, 2)}\n`);
console.log('Checking card counts, page sizes, card backs and text that does not fit.');
const problems = await checkFiles(made, RULES);
for (const problem of problems) console.log(`  ${problem}`);
if (problems.length > 0) process.exitCode = 1;
else console.log('All checks passed. Print at 100 percent, and measure the bar on the first page.');
