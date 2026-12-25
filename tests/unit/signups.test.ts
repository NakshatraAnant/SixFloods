import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { KIT, WHOLE_KIT } from '@game/data';
import { CONSENT_WORDS, type StoredHost } from '@game/records';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { readyFiles } from '../../apps/server/src/kit.ts';
import { createGameServer } from '../../apps/server/src/server.ts';
import { openStore, type Store } from '../../apps/server/src/store.ts';

let folder: string;
let store: Store;
let server: Server;
let home: string;

beforeEach(async () => {
  folder = mkdtempSync(join(tmpdir(), 'signups-'));
  store = await openStore(folder);
  server = createGameServer((_, response) => response.end('a page'), { store, key: 'a key for these tests' });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  home = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterEach(async () => {
  server.closeAllConnections();
  await new Promise((resolve) => server.close(resolve));
  rmSync(folder, { recursive: true, force: true });
});

const MIRA = { name: 'Mira', email: 'mira@example.com', city: 'Pune', groupSize: '5', note: '', consent: true };

async function send(path: string, body: unknown, headers: Record<string, string> = {}) {
  const response = await fetch(home + path, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...headers },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });
  return { status: response.status, body: await response.json() };
}
const kept = () => store.all<StoredHost>('hosts');

describe('Offering to host', () => {
  it('saves what was written, tidied, with the words that were agreed to', async () => {
    const note = 'We play on Thursdays.\r\n\r\nThe table is   small.\u202e';
    const { status, body } = await send('/api/hosts', { ...MIRA, name: '  Mira \n Rao ', email: ' Mira@Example.com ', note });
    expect(status).toBe(201);
    expect(kept()).toEqual([
      {
        id: body.id,
        at: expect.stringMatching(/^\d{4}-\d\d-\d\dT/),
        name: 'Mira Rao',
        email: 'Mira@Example.com',
        city: 'Pune',
        groupSize: '5',
        note: 'We play on Thursdays.\n\nThe table is small.',
        consent: CONSENT_WORDS,
      },
    ]);
  });

  it('says what is wrong with each answer, and saves nothing', async () => {
    const { status, body } = await send('/api/hosts', { name: '  ', email: 'mira', city: '', groupSize: '', note: '', consent: false });
    expect(status).toBe(422);
    expect(body.problems).toEqual({
      name: 'Write your name.',
      email: 'Write an email address, like name@example.com.',
      city: 'Write your city or town.',
      groupSize: 'Choose how many of you usually play.',
      consent: 'Tick this box, or your details cannot be kept.',
    });
    expect(kept()).toEqual([]);
  });

  it('keeps nothing without consent, however it is asked', async () => {
    for (const consent of [undefined, false, 'true', 1, null]) expect((await send('/api/hosts', { ...MIRA, consent })).status).toBe(422);
    expect(kept()).toEqual([]);
  });

  it('takes only the form it asked for', async () => {
    expect((await send('/api/hosts', { ...MIRA, admin: true })).status).toBe(422);
    expect((await send('/api/hosts', '{"name":')).status).toBe(400);
    expect((await send('/api/hosts', MIRA, { 'content-type': 'text/plain' })).status).toBe(415);
    const long = await send('/api/hosts', { ...MIRA, note: 'x'.repeat(200_000) });
    expect(long).toEqual({ status: 413, body: { error: 'That is too long.' } });
    expect(kept()).toEqual([]);
  });

  it('cannot be sent from another site', async () => {
    const other = await send('/api/hosts', MIRA, { origin: 'https://elsewhere.example' });
    expect(other.status).toBe(403);
    expect(kept()).toEqual([]);
    expect((await send('/api/hosts', MIRA, { origin: home })).status).toBe(201);
  });

  it('slows down someone who sends it over and over', async () => {
    const statuses: number[] = [];
    for (let i = 0; i < 9; i++) statuses.push((await send('/api/hosts', { ...MIRA, email: `mira${i}@example.com` })).status);
    expect(statuses.filter((status) => status === 201)).toHaveLength(6);
    expect(statuses.at(-1)).toBe(429);
    expect(kept()).toHaveLength(6);
  });
});

describe('Deleting what was kept', () => {
  it('works from the thank-you page, with the id only that visitor was given', async () => {
    const { body } = await send('/api/hosts', MIRA);
    await send('/api/hosts', { ...MIRA, name: 'Someone else', email: 'else@example.com' });
    expect(await send('/api/hosts/forget', { id: body.id })).toEqual({ status: 200, body: { ok: true } });
    expect(kept().map((host) => host.name)).toEqual(['Someone else']);
  });

  it('works by address, however it is typed, and takes every sign-up under it', async () => {
    await send('/api/hosts', MIRA);
    await send('/api/hosts', { ...MIRA, note: 'Once more' });
    await send('/api/hosts', { ...MIRA, email: 'else@example.com' });
    await send('/api/hosts/forget', { email: '  MIRA@example.com ' });
    expect(kept().map((host) => host.email)).toEqual(['else@example.com']);
  });

  it('never tells anyone whether an address was known', async () => {
    await send('/api/hosts', MIRA);
    const [known, unknown] = [
      await send('/api/hosts/forget', { email: MIRA.email }),
      await send('/api/hosts/forget', { email: 'no@example.com' }),
    ];
    expect(known).toEqual(unknown);
  });

  it('asks for an address when there is none', async () => {
    const { status, body } = await send('/api/hosts/forget', { email: '' });
    expect(status).toBe(422);
    expect(body.error).toBe('Write the email address you signed up with.');
  });
});

describe('Downloading the print kit', () => {
  it('offers only files that exist', () => {
    expect(readyFiles(folder)).toEqual([]);
    writeFileSync(join(folder, KIT[0]!.name), 'not really a PDF');
    writeFileSync(join(folder, KIT[5]!.name), 'neither is this');
    writeFileSync(join(folder, 'pages.json'), JSON.stringify({ [KIT[0]!.name]: 24 }));
    expect(readyFiles(folder)).toEqual([
      { name: KIT[0]!.name, pages: 24, bytes: 16 },
      { name: KIT[5]!.name, pages: null, bytes: 15 },
    ]);
  });

  it('sends every file it offers, and all of them in one', async () => {
    const offered: { name: string; bytes: number; pages: number }[] = await (await fetch(`${home}/api/kit`)).json();
    expect(offered.map((file) => file.name)).toEqual(KIT.map((file) => file.name));
    for (const file of offered) {
      const response = await fetch(`${home}/kit/${file.name}`);
      expect(response.headers.get('content-type')).toBe('application/pdf');
      const data = Buffer.from(await response.arrayBuffer());
      expect(data.length).toBe(file.bytes);
      expect(data.toString('latin1', 0, 5)).toBe('%PDF-');
      expect(file.pages).toBeGreaterThan(0);
    }
    const whole = await fetch(`${home}/kit/${WHOLE_KIT}`);
    expect(whole.headers.get('content-type')).toBe('application/zip');
    expect((await whole.arrayBuffer()).byteLength).toBeGreaterThan(offered.reduce((sum, file) => sum + file.bytes, 0));
  });

  it('sends nothing else from the disk', async () => {
    for (const name of ['pages.json', '..%2f..%2fpackage.json', '../../package.json', '%2e%2e%2f%2e%2e%2f.env', '']) {
      const response = await fetch(`${home}/kit/${name}`);
      expect([name, await response.text()].join(': ')).not.toMatch(/workspaces|01-first/);
    }
  });
});
