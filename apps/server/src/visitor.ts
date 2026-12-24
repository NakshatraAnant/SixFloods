import type { IncomingMessage } from 'node:http';

/**
 * Who is asking, by network address. Behind a hosting service every visitor seems to come from the service itself,
 * so there TRUST_PROXY=1 reads the address the service passes on.
 */
export function visitorOf(request: IncomingMessage): string {
  const passedOn = process.env.TRUST_PROXY === '1' ? String(request.headers['x-forwarded-for'] ?? '') : '';
  return passedOn.split(',').at(-1)?.trim() || request.socket.remoteAddress || 'unknown';
}
