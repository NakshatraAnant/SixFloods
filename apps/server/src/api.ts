import type { IncomingMessage, ServerResponse } from 'node:http';
import { RULES } from '@game/data';

export function sendJson(response: ServerResponse, status: number, body: unknown): void {
  response.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
  response.end(JSON.stringify(body));
}

/** Everything under /api. */
export async function handleApi(pathname: string, _request: IncomingMessage, response: ServerResponse): Promise<void> {
  if (pathname === '/api/health') {
    sendJson(response, 200, { ok: true, rules: RULES.version });
    return;
  }
  sendJson(response, 404, { error: 'There is nothing at this address.' });
}
