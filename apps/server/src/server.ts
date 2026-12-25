import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import type { Playtest } from '@game/records';
import { createApi } from './api.ts';
import { Door } from './key.ts';
import { sendKit } from './kit.ts';
import { OUTPUT } from './paths.ts';
import { keepPlaytest } from './playtests.ts';
import { Rooms } from './rooms/rooms.ts';
import { attachRooms } from './rooms/sockets.ts';
import type { Store } from './store.ts';

/** Shows the pages: the finished build in production, or Vite while developing. */
export type Pages = (request: IncomingMessage, response: ServerResponse) => void;

export interface ServerOptions {
  store: Store;
  /** Opens the founder's studio. */
  key: string;
  /** Everything in the store is invented, and every screen of the studio says so. */
  demo?: boolean;
  /** Where the simulator leaves its reports. */
  reports?: string;
}

/** One server on one port: pages, the print kit, the interface for sign-ups and playtests, and online rooms. */
export function createGameServer(pages: Pages, { store, key, demo = false, reports = OUTPUT }: ServerOptions): Server {
  const api = createApi(new Door(key), { store, demo, reports });
  const server = createServer((request, response) => {
    void answer(request, response, pages, api).catch((error: unknown) => {
      console.error(error);
      if (!response.headersSent) response.writeHead(500, { 'content-type': 'text/plain; charset=utf-8' });
      response.end('Something went wrong on the server.');
    });
  });
  // A record that has been deleted in the studio does not come back because a player answers a question late.
  const keep = (playtest: Playtest, first: boolean) => {
    if (first || store.get('playtests', playtest.id)) keepPlaytest(store, playtest, demo);
  };
  attachRooms(server, new Rooms(keep));
  server.on('close', () => store.close());
  return server;
}

async function answer(request: IncomingMessage, response: ServerResponse, pages: Pages, api: ReturnType<typeof createApi>): Promise<void> {
  response.setHeader('x-content-type-options', 'nosniff');
  response.setHeader('referrer-policy', 'same-origin');
  response.setHeader('x-frame-options', 'DENY');
  const { pathname } = new URL(request.url ?? '/', 'http://localhost');
  if (pathname.startsWith('/api/')) {
    await api(pathname, request, response);
    return;
  }
  if (pathname.startsWith('/kit/')) {
    sendKit(pathname.slice('/kit/'.length), request, response);
    return;
  }
  pages(request, response);
}

/** Without a wish, any of these will do. A port that was asked for is used or refused, never swapped for another. */
const PORTS_TO_TRY = process.env.PORT ? 1 : 10;

/** Starts listening, moving on to the next port if one is taken. */
export function listen(server: Server, port: number, tries = PORTS_TO_TRY): Promise<number> {
  return new Promise((resolve, reject) => {
    const failed = (error: NodeJS.ErrnoException) => {
      if (error.code === 'EADDRINUSE' && tries > 1) resolve(listen(server, port + 1, tries - 1));
      else
        reject(
          error.code === 'EADDRINUSE'
            ? new Error(`Port ${port} is already used by another program. Close that program, or this game if it is already running.`)
            : error,
        );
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
