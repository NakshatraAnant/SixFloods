import { createServer as createVite } from 'vite';
import { printAddresses } from './addresses.ts';
import { STORAGE, WEB } from './paths.ts';
import { chosenPort, createGameServer, listen, type Pages } from './server.ts';
import { openStore } from './store.ts';

/** Development: the same server, with pages built on the fly. */
let pages: Pages = (_request, response) => response.writeHead(503).end('Starting');
const server = createGameServer((request, response) => pages(request, response), await openStore(STORAGE));
const vite = await createVite({
  root: WEB,
  configFile: `${WEB}/vite.config.ts`,
  logLevel: 'warn',
  clearScreen: false,
  server: { middlewareMode: true, hmr: { server }, host: true },
});
pages = (request, response) => vite.middlewares(request, response);

printAddresses(await listen(server, chosenPort()));
