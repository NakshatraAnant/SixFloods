import type { IncomingMessage, ServerResponse } from 'node:http';
import { RULES } from '@game/data';
import { z } from 'zod';
import { Allowances } from './allowance.ts';
import { forgetAddress, keepHost, readHost } from './hosts.ts';
import { readyFiles } from './kit.ts';
import type { Store } from './store.ts';
import { sameSite, visitorOf } from './visitor.ts';

/** What an address answers with. */
export interface Reply {
  status?: number;
  body?: unknown;
}

type Handler = (body: unknown, request: IncomingMessage) => Reply | Promise<Reply>;

const refuse = (status: number, error: string): Reply => ({ status, body: { error } });
const TOO_MANY = refuse(429, 'That is too many tries. Wait a minute.');

/** The largest message taken, in bytes. */
const LARGEST = 16 * 1024;

/** Everything under /api. */
export function createApi(store: Store): (pathname: string, request: IncomingMessage, response: ServerResponse) => Promise<void> {
  const signUps = new Allowances(6, 1 / 30);
  const deletions = new Allowances(10, 1 / 10);
  const forget = z.union([z.strictObject({ id: z.uuid() }), z.strictObject({ email: z.string().min(3).max(300) })]);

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
  };

  const reply = async (pathname: string, request: IncomingMessage): Promise<Reply> => {
    const route = routes[`${request.method} ${pathname}`];
    if (!route) return refuse(404, 'There is nothing at this address.');
    if (request.method === 'GET') return route(null, request);
    if (!sameSite(request)) return refuse(403, 'This can only be done from the site itself.');
    const body = await readBody(request);
    return 'error' in body ? refuse(body.status, body.error) : route(body.value, request);
  };

  return async (pathname, request, response) => {
    const { status = 200, body } = await reply(pathname, request);
    response.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
    response.end(JSON.stringify(body));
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
