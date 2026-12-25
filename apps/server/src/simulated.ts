import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { SimulatedReport } from '@game/records';
import { z } from 'zod';

const share = z.object({ appearances: z.number(), wins: z.number() });
/** The parts of a report the studio shows. */
const report = z.object({
  kind: z.literal('simulated'),
  version: z.string(),
  made: z.string(),
  mode: z.string(),
  twoActions: z.boolean(),
  changes: z.array(z.unknown()),
  sections: z.array(
    z.object({ players: z.number(), now: z.object({ games: z.number(), houses: z.record(z.string(), share), seats: z.array(share) }) }),
  ),
});

/** What `npm run sim` has worked out, the newest first. Files that cannot be read are left out. */
export function simulatedReports(folder: string): SimulatedReport[] {
  let files: string[];
  try {
    files = readdirSync(folder).filter((name) => /^balance-.*\.json$/.test(name));
  } catch {
    return [];
  }
  return files
    .flatMap((file) => {
      try {
        const { version, made, mode, twoActions, changes, sections } = report.parse(JSON.parse(readFileSync(join(folder, file), 'utf8')));
        return [
          {
            file,
            version,
            made,
            mode,
            twoActions,
            changes: changes.map(String),
            sections: sections.map(({ players, now }) => ({ players, ...now })),
          },
        ];
      } catch {
        return [];
      }
    })
    .sort((a, b) => b.made.localeCompare(a.made));
}
