import type { IncomingMessage } from 'node:http';

/**
 * Who is asking, by network address. Behind a hosting service every visitor seems to come from the service itself,
 * so there TRUST_PROXY=1 reads the address the service passes on.
 */
export function visitorOf(request: IncomingMessage): string {
  const passedOn = process.env.TRUST_PROXY === '1' ? String(request.headers['x-forwarded-for'] ?? '') : '';
  return passedOn.split(',').at(-1)?.trim() || request.socket.remoteAddress || 'unknown';
}

/** Only this site's own pages may connect or send anything. Programs that are not browsers send no origin. */
export function sameSite(request: IncomingMessage): boolean {
  const { origin, host } = request.headers;
  if (!origin) return true;
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}
