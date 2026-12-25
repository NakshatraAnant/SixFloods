import type { IncomingMessage, ServerResponse } from 'node:http';
import { RULES } from '@game/data';
import type { Playtest } from '@game/records';
import { z } from 'zod';
import { Allowances } from './allowance.ts';
import { forgetAddress, keepHost, readHost } from './hosts.ts';
import type { Door } from './key.ts';
import { readyFiles } from './kit.ts';
import { keepPlaytest, readScreen } from './playtests.ts';
import { type StudioOptions, studioRoutes } from './studio.ts';
import { sameSite, visitorOf } from './visitor.ts';

/** What an address answers with. */
export interface Reply {
  status?: number;
  body?: unknown;
  /** Something to save instead of a message. */
  file?: { name: string; type: string; data: Buffer };
  headers?: Record<string, string>;
}

type Handler = (body: unknown, request: IncomingMessage) => Reply | Promise<Reply>;

const refuse = (status: number, error: string): Reply => ({ status, body: { error } });
const TOO_MANY = refuse(429, 'That is too many tries. Wait a minute.');

/** The largest message taken, in bytes. The record of a long game with many remarks fits easily. */
const LARGEST = 128 * 1024;

const STUDIO = '/api/studio/';

/** Everything under /api. */
export function createApi(
  door: Door,
  options: StudioOptions,
): (pathname: string, request: IncomingMessage, response: ServerResponse) => Promise<void> {
  const { store, demo } = options;
  const signUps = new Allowances(6, 1 / 30);
  const deletions = new Allowances(10, 1 / 10);
  const games = new Allowances(20, 1 / 20);
  const wrongKeys = new Allowances(8, 1 / 20);
  const forget = z.union([z.strictObject({ id: z.uuid() }), z.strictObject({ email: z.string().min(3).max(300) })]);
  const typedKey = z.strictObject({ key: z.string().max(200) });

  const routes: Record<string, Handler> = {
    'GET /api/health': () => ({ body: { ok: true, rules: RULES.version } }),
    'GET /api/kit': () => ({ body: readyFiles() }),
    'POST /api/hosts': (body, request) => {
      const read = readHost(body);
      if ('problems' in read) return { status: 422, body: read };
      if (!signUps.take(visitorOf(request))) return TOO_MANY;
      return { status: 201, body: { id: keepHost(store, read.host).id } };
    },
    'POST /api/hosts/forget': (body, request) => {
      if (!deletions.take(visitorOf(request))) return TOO_MANY;
      const read = forget.safeParse(body);
      if (!read.success) return refuse(422, 'Write the email address you signed up with.');
      if ('id' in read.data) store.remove('hosts', read.data.id);
      else forgetAddress(store, read.data.email);
      // The answer is the same whether or not the address was known, so nobody can use this to find out who signed up.
      return { body: { ok: true } };
    },
    // Games on one device are finished in the browser, which sends their record here.
    'POST /api/games': (body, request) => {
      if (!games.take(visitorOf(request))) return TOO_MANY;
      const read = readScreen(body);
      if ('error' in read) return refuse(422, read.error);
      return keepPlaytest(store, read.playtest, demo) ? { body: { ok: true } } : refuse(409, 'There is already a record with this name.');
    },
    // Only the browser that sent a record knows its id, so the id is also the key for taking it back.
    'POST /api/games/forget': (body, request) => {
      if (!games.take(visitorOf(request))) return TOO_MANY;
      const read = z.strictObject({ id: z.string().min(16).max(60) }).safeParse(body);
      if (!read.success) return refuse(422, 'There is nothing like that to delete.');
      if (store.get<Playtest>('playtests', read.data.id)?.place === 'screen') store.remove('playtests', read.data.id);
      return { body: { ok: true } };
    },
    'POST /api/studio/enter': (body, request) => {
      if (!door.safe)
        return refuse(
          503,
          'The ADMIN_TOKEN in the file .env is too short. Make it at least 12 letters and digits, and start the server again.',
        );
      const visitor = visitorOf(request);
      if (wrongKeys.spent(visitor)) return TOO_MANY;
      const read = typedKey.safeParse(body);
      if (!read.success || !door.opensWith(read.data.key)) {
        wrongKeys.take(visitor);
        return refuse(401, 'That is not the key.');
      }
      return { body: { ok: true }, headers: { 'set-cookie': door.cookie(request, true) } };
    },
    // Anyone may ask whether they are let in, so that a page need not run into a closed door to find out.
    'GET /api/studio/door': (_, request) => ({ body: { open: door.admits(request) } }),
    'POST /api/studio/leave': (_, request) => ({ body: { ok: true }, headers: { 'set-cookie': door.cookie(request, false) } }),
    ...studioRoutes(options),
  };
  const open = new Set(['GET /api/studio/door', 'POST /api/studio/enter', 'POST /api/studio/leave']);

  const reply = async (pathname: string, request: IncomingMessage): Promise<Reply> => {
    const name = `${request.method} ${pathname}`;
    if (pathname.startsWith(STUDIO) && !open.has(name) && !door.admits(request)) return refuse(401, 'The studio needs its key.');
    const route = Object.hasOwn(routes, name) ? routes[name] : undefined;
    if (!route) return refuse(404, 'There is nothing at this address.');
    if (request.method === 'GET') return route(null, request);
    if (!sameSite(request)) return refuse(403, 'This can only be done from the site itself.');
    const body = await readBody(request);
    return 'error' in body ? refuse(body.status, body.error) : route(body.value, request);
  };

  return async (pathname, request, response) => {
    const { status = 200, body, file, headers = {} } = await reply(pathname, request);
    const facts = file
      ? {
          'content-type': file.type,
          'content-disposition': `attachment; filename="${file.name}"`,
          'content-length': String(file.data.length),
        }
      : { 'content-type': 'application/json; charset=utf-8' };
    response.writeHead(status, { 'cache-control': 'no-store', ...facts, ...headers });
    response.end(file ? file.data : JSON.stringify(body));
  };
}

/** Reads a JSON message of a sensible size. */
async function readBody(request: IncomingMessage): Promise<{ value: unknown } | { status: number; error: string }> {
  if (!request.headers['content-type']?.startsWith('application/json')) return { status: 415, error: 'Send this as JSON.' };
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of request as AsyncIterable<Buffer>) {
    size += chunk.length;
    // The rest is read and thrown away: leaving early would cut the line before the answer is sent.
    if (size <= LARGEST) chunks.push(chunk);
  }
  if (size > LARGEST) return { status: 413, error: 'That is too long.' };
  try {
    return { value: JSON.parse(Buffer.concat(chunks).toString('utf8')) };
  } catch {
    return { status: 400, error: 'That message made no sense to the server.' };
  }
}
