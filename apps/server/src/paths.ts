import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

/** The project folder: the nearest one above this file that lists the workspaces. */
function findRoot(): string {
  let folder = dirname(fileURLToPath(import.meta.url));
  while (true) {
    const file = join(folder, 'package.json');
    if (existsSync(file) && 'workspaces' in JSON.parse(readFileSync(file, 'utf8'))) return folder;
    const above = dirname(folder);
    if (above === folder) throw new Error('The project folder could not be found.');
    folder = above;
  }
}

export const ROOT = findRoot();
export const WEB = join(ROOT, 'apps/web');
export const WEB_BUILD = join(WEB, 'dist');
export const OUTPUT = join(ROOT, 'output');
export const PRINT_KIT = join(OUTPUT, 'print');
/** Sign-ups and playtests. Never committed. */
export const STORAGE = resolve(ROOT, process.env.STORAGE_DIR ?? 'storage');
export const ENV_FILE = resolve(ROOT, process.env.ENV_FILE ?? '.env');
