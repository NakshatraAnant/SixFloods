import { createReadStream, statSync } from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { extname, join, normalize, sep } from 'node:path';

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.pdf': 'application/pdf',
  '.txt': 'text/plain; charset=utf-8',
};

/** Sends a file from inside `folder`. Returns false if there is no such file there. */
export function sendFile(
  folder: string,
  path: string,
  request: IncomingMessage,
  response: ServerResponse,
  headers: Record<string, string> = {},
): boolean {
  let name: string;
  try {
    name = normalize(join(folder, decodeURIComponent(path)));
  } catch {
    return false;
  }
  if (!name.startsWith(folder + sep) || name.includes('\0')) return false;
  const stats = statSync(name, { throwIfNoEntry: false });
  if (!stats?.isFile()) return false;
  response.writeHead(200, {
    'content-type': TYPES[extname(name).toLowerCase()] ?? 'application/octet-stream',
    'content-length': stats.size,
    ...headers,
  });
  if (request.method === 'HEAD') response.end();
  else createReadStream(name).pipe(response);
  return true;
}
