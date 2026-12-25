import { RULES } from '@game/data';
import { checkFiles } from '../../print/src/check.ts';
import { makeFiles } from '../../print/src/make.ts';

/** Makes every PDF of the print kit in a folder of its own, and checks it. The finished kit in `output/` is left alone. */
const problems = await checkFiles(await makeFiles('.cache/print', RULES), RULES);
for (const problem of problems) console.log(problem);
if (problems.length > 0) process.exitCode = 1;
