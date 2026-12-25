import { createHash, createHmac, randomInt, timingSafeEqual } from 'node:crypto';
import { appendFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs';
import type { IncomingMessage } from 'node:http';
import { dirname } from 'node:path';
import { parseEnv } from 'node:util';

const NAME = 'ADMIN_TOKEN';
/** Letters and digits that cannot be taken for one another when they are typed on a phone. */
const LETTERS = 'abcdefghjkmnpqrstuvwxyz23456789';
const GROUPS = 5;
const GROUP = 4;
/** Shorter keys could be guessed. */
const SHORTEST = 12;

export interface StudioKey {
  key: string;
  /** Made just now, so whoever started the server has not seen it yet. */
  fresh: boolean;
}

function newKey(): string {
  const group = () => Array.from({ length: GROUP }, () => LETTERS[randomInt(LETTERS.length)]).join('');
  return Array.from({ length: GROUPS }, group).join('-');
}

/** The studio's key: from the environment, from the .env file, or made now and added to that file. */
export function studioKey(file: string): StudioKey {
  const text = existsSync(file) ? readFileSync(file, 'utf8') : '';
  const known = process.env[NAME]?.trim() || parseEnv(text)[NAME]?.trim();
  if (known) return { key: known, fresh: false };
  const key = newKey();
  const gap = text === '' || text.endsWith('\n') ? '' : '\n';
  mkdirSync(dirname(file), { recursive: true });
  appendFileSync(file, `${gap}# Opens the founder's studio. Change it to lock everyone out, and start the server again.\n${NAME}=${key}\n`);
  return { key, fresh: true };
}

/** Said once, when a key has just been made. */
export function printKey({ key, fresh }: StudioKey, file: string): void {
  if (!fresh) return;
  console.log('The founder studio is at /studio. Its key, shown only this once:\n');
  console.log(`  ${key}\n`);
  console.log(`It is kept in ${file}, which is never shared.\n`);
}

/** Dashes, spaces and capital letters do not matter when a key is typed. */
const tidy = (key: string) => key.toLowerCase().replace(/[\s-]/g, '');
const digest = (text: string) => createHash('sha256').update(text).digest();
/** The same time whatever the difference, so that nobody can find a key letter by letter. */
const same = (a: string, b: string) => timingSafeEqual(digest(a), digest(b));

const COOKIE = 'studio';
const HALF_A_YEAR = 60 * 60 * 24 * 182;

/** Decides who may enter the studio. Whoever has typed the key gets a pass, which stops working when the key changes. */
export class Door {
  private readonly key: string;
  private readonly pass: string;

  constructor(key: string) {
    this.key = tidy(key);
    this.pass = createHmac('sha256', this.key).update('studio pass').digest('base64url');
  }

  /** False when the key in use is too easy to guess, so that the studio stays shut. */
  get safe(): boolean {
    return this.key.length >= SHORTEST;
  }

  opensWith(typed: string): boolean {
    return this.safe && same(tidy(typed), this.key);
  }

  admits(request: IncomingMessage): boolean {
    const passes = (request.headers.cookie ?? '').split(';').flatMap((each) => {
      const [name, value] = each.trim().split('=');
      return name === COOKIE && value ? [value] : [];
    });
    return this.safe && passes.some((pass) => same(pass, this.pass));
  }

  /** The header that hands out the pass, or takes it back. Scripts on a page can never read it. */
  cookie(request: IncomingMessage, admitted: boolean): string {
    const secure = request.headers['x-forwarded-proto'] === 'https' ? '; Secure' : '';
    return `${COOKIE}=${admitted ? this.pass : ''}; Path=/api; HttpOnly; SameSite=Strict; Max-Age=${admitted ? HALF_A_YEAR : 0}${secure}`;
  }
}
