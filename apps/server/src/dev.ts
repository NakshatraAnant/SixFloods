import { createServer as createVite } from 'vite';
import { printAddresses } from './addresses.ts';
import { WEB } from './paths.ts';
import { chosenPort, createGameServer, listen, type Pages } from './server.ts';

/** Development: the same server, with pages built on the fly. */
let pages: Pages = (_request, response) => response.writeHead(503).end('Starting');
const server = createGameServer((request, response) => pages(request, response));
const vite = await createVite({
  root: WEB,
  configFile: `${WEB}/vite.config.ts`,
  logLevel: 'warn',
  clearScreen: false,
  server: { middlewareMode: true, hmr: { server }, host: true, allowedHosts: true },
});
pages = (request, response) => vite.middlewares(request, response);

printAddresses(await listen(server, chosenPort()));
