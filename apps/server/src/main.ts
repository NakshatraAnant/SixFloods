import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { welcome } from './addresses.ts';
import { sendFile } from './files.ts';
import { printKey, studioKey } from './key.ts';
import { ENV_FILE, STORAGE, WEB_BUILD } from './paths.ts';
import { chosenPort, createGameServer, type Pages } from './server.ts';
import { openStore } from './store.ts';

/** Production: serves the finished build. */
if (!existsSync(join(WEB_BUILD, 'index.html'))) {
  console.error('There is no build yet. Run: npm run build');
  process.exit(1);
}

const SAFE_PAGE = {
  'content-security-policy':
    "default-src 'self'; img-src 'self' data: blob:; connect-src 'self' ws: wss:; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'",
  'cache-control': 'no-cache',
};

const pages: Pages = (request, response) => {
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    response.writeHead(405).end();
    return;
  }
  const { pathname } = new URL(request.url ?? '/', 'http://localhost');
  // Files with a fingerprint in their name never change, so browsers may keep them.
  const headers = pathname.startsWith('/assets/') ? { 'cache-control': 'public, max-age=31536000, immutable' } : SAFE_PAGE;
  if (pathname !== '/' && sendFile(WEB_BUILD, pathname, request, response, headers)) return;
  if (pathname.startsWith('/assets/')) {
    response.writeHead(404).end();
    return;
  }
  // Every other address is a page of the app, which works out for itself what to show.
  sendFile(WEB_BUILD, 'index.html', request, response, SAFE_PAGE);
};

const key = studioKey(ENV_FILE);
await welcome(createGameServer(pages, { store: await openStore(STORAGE), key: key.key }), chosenPort());
printKey(key, ENV_FILE);
