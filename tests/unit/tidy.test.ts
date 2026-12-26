import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const TEXT = /\.(ts|tsx|mts|mjs|js|css|html|json|svg)$/;
const SKIP = new Set(['node_modules', 'dist']);

function sources(folder: string): string[] {
  return readdirSync(folder, { withFileTypes: true }).flatMap((entry) => {
    if (SKIP.has(entry.name)) return [];
    const path = join(folder, entry.name);
    if (entry.isDirectory()) return sources(path);
    return TEXT.test(entry.name) ? [path.replaceAll('\\', '/')] : [];
  });
}

const files = ['packages', 'apps', 'tools', 'tests'].flatMap(sources).map((path) => ({ path, text: readFileSync(path, 'utf8') }));
const having = (pattern: RegExp) => files.filter(({ text }) => pattern.test(text)).map(({ path }) => path);

// Both patterns are put together from pieces, so that this file does not find itself.
describe('the code as a whole', () => {
  it('writes the working title in one place, so that one edit renames the game', () => {
    const workingTitle = new RegExp(['Six', 'Floods'].join('[ _-]?'));
    expect(files.length).toBeGreaterThan(200);
    // The second is the name of the founder's own PDF, which stays what it is whatever the game is called.
    const allowed = ['packages/data/src/product.ts', 'tools/setup/attachments.ts'];
    expect(having(workingTitle).filter((path) => !allowed.includes(path))).toEqual([]);
  });

  it('has no notes about unfinished work', () => {
    const notes = new RegExp(`\\b(${['TO' + 'DO', 'FIX' + 'ME', 'HA' + 'CK', 'lorem' + ' ipsum', 'coming' + ' soon'].join('|')})\\b`, 'i');
    expect(having(notes)).toEqual([]);
  });

  it('skips no test and runs none alone', () => {
    const switched = new RegExp(`\\b(it|test|describe)\\.(${['sk' + 'ip', 'on' + 'ly', 'fix' + 'me', 'to' + 'do'].join('|')})\\b`);
    expect(having(switched)).toEqual([]);
  });

  it('lets nothing on a page move for ever, which would empty the battery of a phone while people think', () => {
    const endless = new RegExp(['\\binfi' + 'nite\\b', '<ani' + 'mate', 'repeat' + 'Count'].join('|'));
    expect(having(endless).filter((path) => /^(apps\/web|packages\/ui)\//.test(path))).toEqual([]);
  });
});
