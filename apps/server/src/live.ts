import { createServer as createVite } from 'vite';
import { welcome } from './addresses.ts';
import { WEB } from './paths.ts';
import { createGameServer, type Pages, type ServerOptions } from './server.ts';

/** The same server as in production, with pages that are built on the fly. For development and for the demo. */
export async function startLive(options: ServerOptions, port: number): Promise<void> {
  let pages: Pages = (_request, response) => response.writeHead(503).end('Starting');
  const server = createGameServer((request, response) => pages(request, response), options);
  const vite = await createVite({
    root: WEB,
    configFile: `${WEB}/vite.config.ts`,
    logLevel: 'warn',
    clearScreen: false,
    server: { middlewareMode: true, hmr: { server }, host: true },
  });
  pages = (request, response) => vite.middlewares(request, response);
  await welcome(server, port);
}
