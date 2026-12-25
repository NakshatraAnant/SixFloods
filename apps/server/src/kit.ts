import { readFileSync, statSync } from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { join } from 'node:path';
import { KIT, type KitName, WHOLE_KIT } from '@game/data';
import { sendFile } from './files.ts';
import { PRINT_KIT } from './paths.ts';
import { zip } from './zip.ts';

/** A file of the print kit that is ready to download. */
export interface ReadyFile {
  name: KitName;
  pages: number | null;
  bytes: number;
}

/** The files that have been made. Nothing is offered that is not there. */
export function readyFiles(folder = PRINT_KIT): ReadyFile[] {
  let pages: Record<string, number> = {};
  try {
    pages = JSON.parse(readFileSync(join(folder, 'pages.json'), 'utf8'));
  } catch {
    // The files can be offered without saying how long they are.
  }
  return KIT.flatMap(({ name }) => {
    const bytes = statSync(join(folder, name), { throwIfNoEntry: false })?.size;
    return bytes ? [{ name, pages: pages[name] ?? null, bytes }] : [];
  });
}

/** Sends one file of the kit, or all of them in one. */
export function sendKit(name: string, request: IncomingMessage, response: ServerResponse): void {
  const ready = readyFiles();
  if (name === WHOLE_KIT && ready.length === KIT.length) {
    const body = zip(ready.map((file) => ({ name: file.name, data: readFileSync(join(PRINT_KIT, file.name)) })));
    response.writeHead(200, { 'content-type': 'application/zip', 'content-length': body.length, 'cache-control': 'no-cache' });
    response.end(request.method === 'HEAD' ? undefined : body);
    return;
  }
  if (ready.some((file) => file.name === name) && sendFile(PRINT_KIT, name, request, response, { 'cache-control': 'no-cache' })) return;
  response.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
  response.end('That file has not been made yet. Run: npm run print');
}
