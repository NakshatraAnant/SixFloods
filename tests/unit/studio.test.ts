import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { SCORE_SOURCES } from '@game/data';
import { applyAction, viewFor } from '@game/engine';
import {
  emptyPlaytest,
  EXPORTS,
  noNotes,
  type Playtest,
  recordOf,
  type SimulatedReport,
  type StudioData,
  withAnswers,
} from '@game/records';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Door, studioKey } from '../../apps/server/src/key.ts';
import { createGameServer } from '../../apps/server/src/server.ts';
import { openStore, type Store } from '../../apps/server/src/store.ts';
import { randomAction, randomGame } from '../randomPlay.ts';

const KEY = 'reed-delt-silt-22xy-kiln';

let folder: string;
let store: Store;
let server: Server;
let home: string;
/** The pass, as the browser would send it back. */
let cookie: string;

async function open(options: { key?: string; demo?: boolean } = {}) {
  store = await openStore(join(folder, 'storage'));
  server = createGameServer((_, response) => response.end('a page'), { store, key: KEY, reports: join(folder, 'reports'), ...options });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  home = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
}
async function shut() {
  server.closeAllConnections();
  await new Promise((resolve) => server.close(resolve));
}

beforeEach(async () => {
  folder = mkdtempSync(join(tmpdir(), 'studio-'));
  cookie = '';
  await open();
});
afterEach(async () => {
  await shut();
  rmSync(folder, { recursive: true, force: true });
});

async function ask<T>(path: string, body?: unknown, headers: Record<string, string> = {}) {
  const response = await fetch(home + path, {
    headers: { ...(cookie ? { cookie } : {}), ...(body === undefined ? {} : { 'content-type': 'application/json' }), ...headers },
    ...(body === undefined ? {} : { method: 'POST', body: JSON.stringify(body) }),
  });
  return { status: response.status, headers: response.headers, body: (await response.json()) as T };
}
async function enter(key = KEY) {
  const answer = await ask('/api/studio/enter', { key });
  cookie = answer.headers.get('set-cookie')?.split(';')[0] ?? '';
  return answer;
}
const everything = async () => (await ask<StudioData>('/api/studio/all')).body;

const TABLE: Playtest = {
  ...emptyPlaytest('0123456789abcdef-table', '2026-12-20', 4),
  city: 'Pune',
  winners: [1],
  quotes: ['Can we go again?'],
};

/** The record a browser sends after a real finished game. */
function finishedGame(id = '0123456789abcdef-screen', bots = [1, 2, 3]): Playtest {
  let { state, rng } = randomGame(4, id);
  while (state.phase !== 'finished') {
    const result = applyAction(state, randomAction(state, rng));
    if (!result.ok) throw new Error(result.reason);
    state = result.state;
  }
  return recordOf(viewFor(state, 0), {
    id,
    ended: new Date(),
    place: 'screen',
    bots,
    level: 'easy',
    times: [],
    seconds: 600,
    lookedUp: ['ties'],
  });
}

describe('The key of the studio', () => {
  const file = () => join(folder, '.env');

  it('is made once, kept beside whatever else is in the file, and easy to type', () => {
    writeFileSync(file(), 'PORT=4600');
    const first = studioKey(file());
    expect(first.fresh).toBe(true);
    expect(first.key).toMatch(/^([a-hjkmnp-z2-9]{4}-){4}[a-hjkmnp-z2-9]{4}$/);
    expect(studioKey(file())).toEqual({ key: first.key, fresh: false });
    expect(readFileSync(file(), 'utf8')).toMatch(/^PORT=4600\n# .+\nADMIN_TOKEN=.+\n$/);
    expect(studioKey(join(folder, '.env2')).key).not.toBe(first.key);
  });

  it('can be kept in a folder that is not there yet', () => {
    const deep = join(folder, 'new', 'folder', '.env');
    expect(studioKey(deep).fresh).toBe(true);
    expect(studioKey(deep).fresh).toBe(false);
  });

  it('can come from the environment instead', () => {
    vi.stubEnv('ADMIN_TOKEN', 'from-somewhere-else');
    expect(studioKey(file())).toEqual({ key: 'from-somewhere-else', fresh: false });
    vi.unstubAllEnvs();
  });

  it('does not mind capitals, spaces or missing dashes, but minds everything else', () => {
    const door = new Door(KEY);
    for (const typed of [KEY, KEY.toUpperCase(), ' reed delt silt 22xy kiln ', 'reeddeltsilt22xykiln'])
      expect(door.opensWith(typed)).toBe(true);
    for (const typed of ['', 'reed', `${KEY}a`, 'reed-delt-silt-22xy-kilm']) expect(door.opensWith(typed)).toBe(false);
  });

  it('keeps the studio shut when it is too short', async () => {
    await shut();
    await open({ key: 'short' });
    const answer = await enter('short');
    expect(answer.status).toBe(503);
    expect(answer.body).toEqual({ error: expect.stringContaining('too short') });
    expect((await ask('/api/studio/all')).status).toBe(401);
  });
});

describe('The door of the studio', () => {
  const PLACES: [string, unknown?][] = [
    ['/api/studio/all'],
    ['/api/studio/simulated'],
    ...Object.keys(EXPORTS).map((name): [string] => [`/api/studio/export/${name}`]),
    ['/api/studio/playtests', TABLE],
    ['/api/studio/delete', { shelf: 'playtests', id: TABLE.id }],
    ['/api/studio/notes', noNotes()],
    ['/api/studio/anything'],
  ];

  it('is shut to everyone without a pass', async () => {
    store.put('playtests', TABLE);
    for (const guess of ['', 'studio=', 'studio=guess', 'other=1; studio=a=b']) {
      cookie = guess;
      for (const [path, body] of PLACES) expect((await ask(path, body)).status, path).toBe(401);
    }
    expect(store.all('playtests')).toHaveLength(1);
  });

  it('opens with the key, and gives a pass that no script can read and no other site can use', async () => {
    const answer = await enter(KEY.toUpperCase());
    expect(answer.status).toBe(200);
    const given = answer.headers.get('set-cookie')!;
    for (const part of ['HttpOnly', 'SameSite=Strict', 'Path=/api']) expect(given).toContain(part);
    expect(given).not.toContain(KEY);
    expect((await ask('/api/studio/all')).status).toBe(200);
  });

  it('tells anyone whether they are let in, and nothing more', async () => {
    expect((await ask('/api/studio/door')).body).toEqual({ open: false });
    await enter();
    expect((await ask('/api/studio/door')).body).toEqual({ open: true });
  });

  it('refuses the wrong key, and stops anyone who keeps guessing', async () => {
    const wrong = await enter('reed-delt-silt-22xy-wall');
    expect(wrong.status).toBe(401);
    expect(wrong.headers.get('set-cookie')).toBeNull();
    let last = 0;
    for (let i = 0; i < 8; i++) last = (await enter(`guess number ${i}`)).status;
    expect(last).toBe(429);
    expect((await enter()).status).toBe(429);
  });

  it('never locks out a founder who has the right key, however often they use it', async () => {
    for (let i = 0; i < 30; i++) expect((await enter()).status).toBe(200);
  });

  it('forgets a pass when the key changes, and takes it back on leaving', async () => {
    await enter();
    const left = await ask('/api/studio/leave', {});
    expect(left.headers.get('set-cookie')).toContain('Max-Age=0');
    await shut();
    await open({ key: 'another-key-altogether' });
    expect((await ask('/api/studio/all')).status).toBe(401);
  });

  it('takes nothing that comes from another site', async () => {
    await enter();
    expect((await ask('/api/studio/playtests', TABLE, { origin: 'http://elsewhere.example' })).status).toBe(403);
    expect(store.all('playtests')).toEqual([]);
  });
});

describe('What the studio keeps', () => {
  beforeEach(() => enter());

  it('begins with nothing at all', async () => {
    expect(await everything()).toEqual({ demo: false, hosts: [], playtests: [], notes: noNotes() });
  });

  it('saves a playtest, and a newer edition of it in the same place', async () => {
    const first = (await ask<Playtest>('/api/studio/playtests', TABLE)).body;
    expect(first).toEqual({ ...TABLE, at: expect.stringMatching(/^\d{4}-\d\d-\d\dT/) });
    await ask('/api/studio/playtests', { ...TABLE, groupAgain: true });
    expect((await everything()).playtests).toEqual([{ ...first, groupAgain: true }]);
  });

  it('tidies what was typed, and refuses what cannot be', async () => {
    const saved = (await ask<Playtest>('/api/studio/playtests', { ...TABLE, city: '  Pune \n City ', quotes: ['One\r\ntwo\u202e'] })).body;
    expect(saved).toMatchObject({ city: 'Pune City', quotes: ['One\ntwo'] });
    const players = TABLE.players;
    const wrong: Partial<Playtest>[] = [
      { date: '2026-13-01' },
      { date: 'yesterday' },
      { version: ' ' },
      { players: players.slice(0, 3) },
      { players: players.map((player) => ({ ...player, house: 'kesh' as const })) },
      { players: players.map((player) => ({ ...player, enjoyment: 11 })) },
      { winners: [4] },
      { winners: [1, 1] },
      { firstPlayer: 7 },
      { cardsTurned: 10, cardsTurnedWrongly: 11 },
      { pledgesMade: 1, pledgesBroken: 2 },
      { minutes: -1 },
      { place: 'online' },
      { id: 'short' },
      { rules: [{ rule: 'Not an id', kind: 'looked up', note: '' }] },
      { extra: true } as never,
    ];
    for (const change of wrong) {
      const { status, body } = await ask<{ error: string }>('/api/studio/playtests', { ...TABLE, ...change });
      expect(status, JSON.stringify(change).slice(0, 80)).toBe(422);
      expect(body.error).toBeTruthy();
    }
    expect((await everything()).playtests).toHaveLength(1);
  });

  it('deletes one record and leaves the rest', async () => {
    store.put('playtests', TABLE);
    store.put('playtests', { ...TABLE, id: 'fedcba9876543210-table' });
    expect((await ask('/api/studio/delete', { shelf: 'playtests', id: TABLE.id })).body).toEqual({ removed: true });
    expect((await ask('/api/studio/delete', { shelf: 'playtests', id: TABLE.id })).body).toEqual({ removed: false });
    expect((await ask('/api/studio/delete', { shelf: 'studio', id: 'gate' })).status).toBe(422);
    expect((await everything()).playtests.map((each) => each.id)).toEqual(['fedcba9876543210-table']);
  });

  it('keeps the notes for the gate', async () => {
    const notes = { ...noNotes(), designerSigned: true, designerDate: '2026-12-20', hours: { '2026-12-14': 26.5 } };
    expect((await ask('/api/studio/notes', notes)).status).toBe(200);
    expect((await everything()).notes).toEqual({ ...notes, at: expect.any(String) });
    for (const change of [{ hours: { '2026-12-14': 200 } }, { hours: { monday: 3 } }, { designerDate: 'soon' }])
      expect((await ask('/api/studio/notes', { ...notes, ...change })).status).toBe(422);
  });

  it('hands everything over as files, with a name that says when', async () => {
    store.put('playtests', TABLE);
    for (const name of Object.keys(EXPORTS)) {
      const response = await fetch(`${home}/api/studio/export/${name}`, { headers: { cookie } });
      expect(response.status).toBe(200);
      const [title, kind] = name.split('.');
      expect(response.headers.get('content-disposition')).toMatch(
        new RegExp(`^attachment; filename="${title}-\\d{4}-\\d\\d-\\d\\d\\.${kind}"$`),
      );
      const data = Buffer.from(await response.arrayBuffer());
      if (kind === 'json') expect(JSON.parse(data.toString()).playtests).toEqual([TABLE]);
      if (kind === 'zip') expect(data.subarray(0, 4)).toEqual(Buffer.from([0x50, 0x4b, 3, 4]));
      if (name === 'playtests.csv') expect(data.toString()).toContain('Can we go again?');
    }
  });

  it('shows the simulator’s reports, and copes when there are none or one is damaged', async () => {
    expect((await ask('/api/studio/simulated')).body).toEqual([]);
    const reports = join(folder, 'reports');
    mkdirSync(reports);
    const now = {
      games: 10,
      houses: { kesh: { appearances: 5, wins: 2, points: 90 } },
      seats: [{ appearances: 10, wins: 3, points: 1 }],
      more: 1,
    };
    const report = {
      kind: 'simulated',
      version: '1.0',
      made: '2026-12-24T10:00:00.000Z',
      mode: 'full',
      twoActions: false,
      changes: [],
      sections: [{ players: 4, now }],
    };
    writeFileSync(join(reports, 'balance-1.0.json'), JSON.stringify(report));
    writeFileSync(join(reports, 'balance-half.json'), '{"kind":"simul');
    writeFileSync(join(reports, 'something.json'), '{}');
    const { body } = await ask<SimulatedReport[]>('/api/studio/simulated');
    expect(body).toHaveLength(1);
    expect(body[0]).toMatchObject({
      file: 'balance-1.0.json',
      sections: [{ players: 4, games: 10, houses: { kesh: { appearances: 5, wins: 2 } } }],
    });
  });

  it('marks everything on a demo server as invented', async () => {
    await shut();
    await open({ demo: true });
    await enter();
    await ask('/api/studio/playtests', TABLE);
    const all = await everything();
    expect(all.demo).toBe(true);
    expect(all.playtests[0]!.demo).toBe(true);
    const response = await fetch(`${home}/api/studio/export/playtests.csv`, { headers: { cookie } });
    expect(response.headers.get('content-disposition')).toContain('demo-playtests');
  });
});

describe('Games finished in a browser', () => {
  it('are kept without a key, and once however often they arrive', async () => {
    const game = finishedGame();
    expect((await ask('/api/games', game)).status).toBe(200);
    const said = withAnswers(game, 0, { enjoyment: 7, again: true, price: 1500, remove: '', quote: 'Close!' });
    expect((await ask('/api/games', said)).status).toBe(200);
    expect(store.all<Playtest>('playtests')).toEqual([{ ...said, at: expect.any(String) }]);
  });

  it('are refused if they carry a name, a place or impossible scores', async () => {
    const game = finishedGame();
    const change = (seat: number, patch: Partial<Playtest['players'][0]>) => ({
      ...game,
      players: game.players.map((player, i) => (i === seat ? { ...player, ...patch } : player)),
    });
    const loser = game.players.findIndex((_, seat) => !game.winners.includes(seat));
    const none = Object.fromEntries(SCORE_SOURCES.map((source) => [source, 0])) as Playtest['players'][0]['sources'];
    for (const wrong of [
      change(0, { name: 'Mira' }),
      { ...game, city: 'Pune' },
      { ...game, place: 'table' },
      { ...game, place: 'online' },
      { ...game, winners: [loser] },
      { ...game, winners: [] },
      change(0, { total: 999 }),
      change(0, { sources: none, total: 5 }),
      change(0, { sources: null }),
      change(0, { bot: true }),
      { hello: 'there' },
      null,
    ])
      expect((await ask('/api/games', wrong)).status).toBe(422);
    expect(store.all('playtests')).toEqual([]);
  });

  it('can never take the place of a game from the studio or a room', async () => {
    const game = finishedGame();
    for (const place of ['table', 'online'] as const) {
      store.put('playtests', { ...TABLE, id: game.id, place });
      expect((await ask('/api/games', game)).status).toBe(409);
      expect(store.get<Playtest>('playtests', game.id)!.place).toBe(place);
    }
  });

  it('cannot flood the store', async () => {
    let refused = 0;
    for (let i = 0; i < 25; i++) if ((await ask('/api/games', { nothing: i })).status === 429) refused++;
    expect(refused).toBeGreaterThan(0);
  });
});
