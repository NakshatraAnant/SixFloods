import { existsSync } from 'node:fs';
import { BLUEPRINT, takeAttachments } from './attachments.ts';

/** `npm run reference`: takes the files out of the blueprint PDF, without Python. */
if (!existsSync(BLUEPRINT)) {
  console.error(`${BLUEPRINT} is not in this folder. Copy it next to package.json and run this again.`);
  process.exit(1);
}
const { saved, missing, others } = await takeAttachments(BLUEPRINT, 'reference');
for (const name of saved) console.log(`Saved reference/${name}`);
if (others.length > 0) console.log(`Also attached, and left in the PDF: ${others.join(', ')}`);
if (missing.length > 0) {
  console.error(`Not attached to this PDF: ${missing.join(', ')}`);
  process.exitCode = 1;
}
