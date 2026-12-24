import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import { handleApi } from './api.ts';
import { sendFile } from './files.ts';
import { PRINT_KIT } from './paths.ts';
import { Rooms } from './rooms/rooms.ts';
import { attachRooms } from './rooms/sockets.ts';

/** Shows the pages: the finished build in production, or Vite while developing. */
export type Pages = (request: IncomingMessage, response: ServerResponse) => void;

/** One server on one port: pages, the print kit, the interface for sign-ups and playtests, and online rooms. */
export function createGameServer(pages: Pages): Server {
  const server = createServer((request, response) => {
    void answer(request, response, pages).catch((error: unknown) => {
      console.error(error);
      if (!response.headersSent) response.writeHead(500, { 'content-type': 'text/plain; charset=utf-8' });
      response.end('Something went wrong on the server.');
    });
  });
  attachRooms(server, new Rooms());
  return server;
}

async function answer(request: IncomingMessage, response: ServerResponse, pages: Pages): Promise<void> {
  response.setHeader('x-content-type-options', 'nosniff');
  response.setHeader('referrer-policy', 'same-origin');
  response.setHeader('x-frame-options', 'DENY');
  const { pathname } = new URL(request.url ?? '/', 'http://localhost');
  if (pathname.startsWith('/api/')) {
    await handleApi(pathname, request, response);
    return;
  }
  if (pathname.startsWith('/kit/')) {
    if (!sendFile(PRINT_KIT, pathname.slice('/kit/'.length), request, response, { 'cache-control': 'no-cache' })) {
      response.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
      response.end('That file has not been made yet. Run: npm run print');
    }
    return;
  }
  pages(request, response);
}

/** Starts listening, moving on to the next port if one is taken. */
export function listen(server: Server, port: number, tries = 10): Promise<number> {
  return new Promise((resolve, reject) => {
    const failed = (error: NodeJS.ErrnoException) => {
      if (error.code === 'EADDRINUSE' && tries > 1) resolve(listen(server, port + 1, tries - 1));
      else reject(error);
    };
    server.once('error', failed);
    server.listen(port, () => {
      server.off('error', failed);
      resolve(port);
    });
  });
}

export const DEFAULT_PORT = 4600;
export const chosenPort = () => Number(process.env.PORT) || DEFAULT_PORT;
