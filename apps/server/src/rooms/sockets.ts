import type { IncomingMessage, Server } from 'node:http';
import type { ClientMessage, ServerMessage } from '@game/online';
import { type WebSocket, WebSocketServer } from 'ws';
import { networkAddresses } from '../addresses.ts';
import { Allowance, Allowances } from '../allowance.ts';
import { visitorOf } from '../visitor.ts';
import { readMessage } from './checks.ts';
import type { Line, Room } from './room.ts';
import type { Rooms } from './rooms.ts';

/** Larger than any honest message. */
const LARGEST_MESSAGE = 8 * 1024;
/** A quiet connection is checked this often, so that someone who has vanished is noticed. */
const HEARTBEAT = 20_000;
/** After this many messages over the limit, the connection is closed. */
const PATIENCE = 50;

export const ROOM_PATH = '/ws';

/** Answers browsers that connect to play online. */
export function attachRooms(server: Server, rooms: Rooms): void {
  const sockets = new WebSocketServer({
    noServer: true,
    maxPayload: LARGEST_MESSAGE,
    // One look at the table is much like the last, so it packs very small.
    perMessageDeflate: { threshold: 1024, zlibDeflateOptions: { level: 4 } },
  });
  // Tries at a code, and new rooms, are counted by address, because a visitor can open many connections.
  const tries = new Allowances(30, 0.5);
  const newRooms = new Allowances(30, 0.05);

  server.on('upgrade', (request, socket, head) => {
    // While developing, the page's own reload connection shares this server.
    if (request.headers['sec-websocket-protocol']?.startsWith('vite-')) return;
    const { pathname } = new URL(request.url ?? '/', 'http://localhost');
    if (pathname !== ROOM_PATH || !sameSite(request)) {
      socket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n');
      return;
    }
    sockets.handleUpgrade(request, socket, head, (ws) => answer(ws, request));
  });
  server.on('close', () => rooms.close());

  function answer(ws: WebSocket, request: IncomingMessage): void {
    const visitor = visitorOf(request);
    const share = homeAddress(request);
    const messages = new Allowance(60, 12);
    const chats = new Allowance(6, 0.5);
    let excess = 0;
    let place: { room: Room; person: number } | null = null;
    const send = (message: ServerMessage) => {
      if (ws.readyState === ws.OPEN) ws.send(JSON.stringify(message));
    };
    const line: Line = { send };
    const notice = (text: string) => send({ type: 'notice', text });

    /** Coming in. Everything else needs a place in a room. */
    const enter = (message: Extract<ClientMessage, { type: 'create' | 'join' | 'rejoin' }>): void => {
      if (place) {
        notice('You are already in a room.');
        return;
      }
      if (!tries.take(visitor) || (message.type === 'create' && !newRooms.take(visitor))) {
        notice('That is too many tries. Wait a minute.');
        return;
      }
      const entry =
        message.type === 'create'
          ? rooms.create(message.name, line, share)
          : message.type === 'join'
            ? rooms.join(message.code, message.name, line, share)
            : rooms.rejoin(message.code, message.key, line, share);
      if (!('reason' in entry)) place = entry;
      else if (message.type === 'rejoin') send({ type: 'gone', reason: entry.reason, seatKept: false });
      else notice(entry.reason);
    };

    const handle = (message: ClientMessage): void => {
      if (message.type === 'create' || message.type === 'join' || message.type === 'rejoin') {
        enter(message);
        return;
      }
      if (!place) {
        notice('Join a room first.');
        return;
      }
      const { room, person } = place;
      room.lastUsed = Date.now();
      switch (message.type) {
        case 'settings':
          room.changeSettings(person, message.settings);
          break;
        case 'house':
          room.chooseHouse(person, message.house);
          break;
        case 'start':
          room.start(person);
          break;
        case 'again':
          room.again(person);
          break;
        case 'remove':
          room.remove(person, message.member);
          break;
        case 'leave':
          place = null;
          room.leave(person);
          break;
        case 'act':
          room.act(person, message.action);
          break;
        case 'seen':
          room.seen(person, message.step);
          break;
        case 'chat':
          if (chats.take()) room.chat(person, message.to, message.text);
          else notice('You are writing very fast. Wait a moment.');
          break;
      }
    };

    ws.on('message', (data, isBinary) => {
      if (!messages.take()) {
        if (++excess > PATIENCE) ws.close(1008, 'Too many messages');
        else if (excess === 1) notice('That was too much at once. Wait a moment.');
        return;
      }
      const message = isBinary ? null : readMessage(String(data));
      if (!message) {
        notice('That message made no sense to the server.');
        return;
      }
      try {
        handle(message);
      } catch (error) {
        // One bad moment in one room must never stop the others.
        console.error(error);
        notice('Something went wrong on the server.');
      }
    });
    ws.on('error', () => ws.terminate());

    let answered = true;
    ws.on('pong', () => {
      answered = true;
    });
    const heartbeat = setInterval(() => {
      if (!answered) return ws.terminate();
      answered = false;
      ws.ping();
    }, HEARTBEAT).unref();
    ws.on('close', () => {
      clearInterval(heartbeat);
      place?.room.dropped(place.person, line);
    });
  }
}

/** Only this site's own pages may open a connection. Programs that are not browsers send no origin. */
function sameSite(request: IncomingMessage): boolean {
  const { origin, host } = request.headers;
  if (!origin) return true;
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

/** "localhost" means something else on every device. This is the address friends in the same house can use. */
function homeAddress(request: IncomingMessage): string | null {
  const { hostname, port } = new URL(`http://${request.headers.host ?? 'localhost'}`);
  if (!['localhost', '127.0.0.1', '[::1]'].includes(hostname)) return null;
  const [address] = networkAddresses();
  return address ? `http://${address}${port ? `:${port}` : ''}` : null;
}
