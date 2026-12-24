import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import WebSocket from 'ws';
import { createBot } from '@game/bots';
import { viewEvents, viewFor, waitingFor, type GameEvent, type GameState, type PlayerView } from '@game/engine';
import type { ClientMessage, RoomSettings, ServerMessage } from '@game/online';
import { Rooms } from '../../apps/server/src/rooms/rooms.ts';
import { attachRooms } from '../../apps/server/src/rooms/sockets.ts';
import { Table } from '../../apps/server/src/rooms/table.ts';

/** Everything here goes over real sockets, and reads the very text that arrives. */

let server: Server;
let rooms: Rooms;
let port = 0;
const open: Browser[] = [];

/** One browser's connection. It keeps every message exactly as it came. */
class Browser {
  readonly raw: string[] = [];
  readonly got: ServerMessage[] = [];
  closed: number | null = null;
  private waiting: (() => void)[] = [];

  private constructor(readonly socket: WebSocket) {
    socket.on('message', (data) => {
      this.raw.push(String(data));
      this.got.push(JSON.parse(String(data)) as ServerMessage);
      this.wake();
    });
    socket.on('close', (code) => {
      this.closed = code;
      this.wake();
    });
    open.push(this);
  }

  static async open(headers: Record<string, string> = {}): Promise<Browser> {
    const socket = new WebSocket(`ws://127.0.0.1:${port}/ws`, { headers });
    await new Promise<void>((resolve, reject) => {
      socket.once('open', resolve);
      socket.once('error', reject);
    });
    return new Browser(socket);
  }

  private wake(): void {
    const waiting = this.waiting;
    this.waiting = [];
    for (const go of waiting) go();
  }

  send(message: ClientMessage | string | Buffer): void {
    this.socket.send(typeof message === 'string' || Buffer.isBuffer(message) ? message : JSON.stringify(message));
  }

  async until<T>(find: () => T | undefined | null | false): Promise<T> {
    const deadline = Date.now() + 10_000;
    for (;;) {
      const found = find();
      if (found) return found;
      if (Date.now() > deadline) throw new Error(`Waited in vain. Last message: ${this.raw.at(-1)?.slice(0, 200)}`);
      await new Promise<void>((resolve) => {
        const timer = setTimeout(resolve, 100);
        this.waiting.push(() => {
          clearTimeout(timer);
          resolve();
        });
      });
    }
  }

  last<T extends ServerMessage['type']>(type: T): Extract<ServerMessage, { type: T }> | undefined {
    return this.got.findLast((message): message is Extract<ServerMessage, { type: T }> => message.type === type);
  }

  /** Joins a room, or opens one if no code is given. Returns the code. */
  async enter(name: string, code?: string): Promise<string> {
    this.send(code ? { type: 'join', code, name } : { type: 'create', name });
    return (await this.until(() => this.last('joined'))).room.code;
  }

  get step(): number {
    const message = this.got.findLast((m) => m.type === 'steps' || m.type === 'game');
    return message?.type === 'steps' ? message.steps.at(-1)!.number : message?.type === 'game' ? message.step : -1;
  }

  get view(): PlayerView {
    const message = this.got.findLast((m) => m.type === 'steps' || m.type === 'game');
    if (message?.type === 'steps') return message.steps.at(-1)!.view;
    if (message?.type === 'game') return message.view;
    throw new Error('No game yet.');
  }
}

const SETTINGS: RoomSettings = {
  players: 4,
  fill: false,
  mode: 'full',
  housePowers: true,
  shortWorks: null,
  difficulty: 'easy',
  preset: '1.0',
  parleySeconds: 600,
  turnSeconds: 0,
};

beforeEach(async () => {
  rooms = new Rooms();
  server = createServer((_request, response) => void response.end());
  attachRooms(server, rooms);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  port = (server.address() as AddressInfo).port;
});
afterEach(async () => {
  for (const browser of open.splice(0)) browser.socket.terminate();
  await new Promise((resolve) => server.close(resolve));
});

/** The same value after a trip through JSON, which is how it reaches a browser. */
const sent = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

describe('a whole game over sockets', () => {
  it('sends each player only their own view, in every message, from the first to the last', async () => {
    // Note every state the server passes through, to compare with what arrives.
    const kept = new Map<number, { state: GameState; events: GameEvent[] }>();
    const keep = Table.prototype['keep'];
    Table.prototype['keep'] = function (this: Table, state, events, bot) {
      keep.call(this, state, events, bot);
      kept.set(this.steps, { state, events });
    };
    try {
      const players = await Promise.all([0, 1, 2, 3].map(() => Browser.open()));
      const code = await players[0]!.enter('Asha');
      for (const [i, name] of ['Ben', 'Cleo', 'Dev'].entries()) await players[i + 1]!.enter(name, code);
      players[0]!.send({ type: 'settings', settings: SETTINGS });
      players[0]!.send({ type: 'start' });
      for (const player of players) await player.until(() => player.last('game'));

      const table = rooms['rooms'].get(code)!['table']!;
      kept.set(0, { state: table['state'], events: [] });
      const brains = players.map((_, seat) => createBot({ style: 'negotiator', difficulty: 'easy', seed: `socket-${seat}` }));
      while (table.phase !== 'finished') {
        const state = table['state'];
        const before = table.steps;
        let acted = false;
        for (const seat of waitingFor(state)) {
          const player = players[seat]!;
          // The decision rests on nothing but what came over this player's own socket.
          await player.until(() => player.step === before || JSON.stringify(player.view) === JSON.stringify(viewFor(state, seat)));
          const action = brains[seat]!.act(player.view);
          if (!action || !('seat' in action)) continue;
          player.send({ type: 'act', action });
          await player.until(() => table.steps > before);
          acted = true;
          break;
        }
        if (!acted) throw new Error(`Nobody would act in ${state.phase}.`);
      }
      for (const player of players) await player.until(() => player.view.phase === 'finished');

      let compared = 0;
      for (const [seat, player] of players.entries()) {
        for (const [i, message] of player.got.entries()) {
          // The full state, or any part of it that belongs to nobody or to someone else, never leaves the server.
          for (const word of ['"secret"', '"decks":[[', '"hands":[[', '"commits"', '"guildDeck":[', '"omens":[', '"rng"']) {
            expect(player.raw[i]).not.toContain(word);
          }
          if (message.type === 'game') expect(message.view).toEqual(sent(viewFor(kept.get(message.step)!.state, seat)));
          if (message.type !== 'steps') continue;
          for (const step of message.steps) {
            const { state, events } = kept.get(step.number)!;
            expect(step.view).toEqual(sent(viewFor(state, seat)));
            expect(step.events).toEqual(sent(viewEvents(events, seat)));
            compared++;
          }
        }
        // Nobody was told that a rival was arranging cards, nor missed anything they could see.
        const numbers = player.got.flatMap((message) => (message.type === 'steps' ? message.steps.map((step) => step.number) : []));
        const visible = [...kept].filter(([n, { events }]) => n > 0 && (events.length === 0 || viewEvents(events, seat).length > 0));
        expect(numbers).toEqual(visible.map(([n]) => n));
      }
      expect(compared).toBeGreaterThan(500);
      await players[0]!.until(() => players[0]!.last('room')?.room.stage === 'finished');
    } finally {
      Table.prototype['keep'] = keep;
    }
  });

  it('gives a player who comes back over a new connection the same table, and only theirs', async () => {
    const asha = await Browser.open();
    const ben = await Browser.open();
    const code = await asha.enter('Asha');
    await ben.enter('Ben', code);
    asha.send({ type: 'settings', settings: { ...SETTINGS, fill: true } });
    asha.send({ type: 'start' });
    await ben.until(() => ben.last('game'));
    const { key } = ben.last('joined')!;
    ben.socket.terminate();
    await asha.until(() => asha.last('room')?.room.members[1]?.here === false);

    const thief = await Browser.open();
    thief.send({ type: 'rejoin', code, key: 'not the key' });
    expect((await thief.until(() => thief.last('gone'))).reason).toBe('Your seat in this room is gone.');

    const again = await Browser.open();
    again.send({ type: 'rejoin', code, key });
    const game = await again.until(() => again.last('game'));
    expect(game.view.viewer).toBe(1);
    expect(game.view).toEqual(sent(rooms['rooms'].get(code)!['table']!.viewFor(1)));
    await asha.until(() => asha.last('room')?.room.members[1]?.here === true);
  });
});

describe('unwelcome messages', () => {
  it('turns away pages from other sites, and other addresses', async () => {
    await expect(Browser.open({ origin: 'http://elsewhere.example' })).rejects.toThrow('403');
    const own = await Browser.open({ origin: `http://127.0.0.1:${port}` });
    expect(await own.enter('Asha')).toHaveLength(6);
    const wrong = new WebSocket(`ws://127.0.0.1:${port}/elsewhere`);
    await expect(new Promise((_, reject) => wrong.once('error', reject))).rejects.toThrow('403');
  });

  it('answers nonsense politely and carries on', async () => {
    const browser = await Browser.open();
    const nonsense = [
      'not json',
      '[]',
      '{"type":"advance"}',
      '{"type":"create"}',
      '{"type":"create","name":"Asha","admin":true}',
      '{"type":"create","name":{"$gt":""}}',
      `{"type":"create","name":"${'x'.repeat(200)}"}`,
      Buffer.from('{"type":"create","name":"Asha"}'),
    ];
    // The last one is right in every way but arrives as bytes, which no page of ours sends.
    for (const message of nonsense) browser.send(message);
    await browser.until(() => browser.got.length === nonsense.length);
    expect(new Set(browser.got.map((m) => (m.type === 'notice' ? m.text : m.type)))).toEqual(
      new Set(['That message made no sense to the server.']),
    );
    browser.send({ type: 'start' });
    await browser.until(() => browser.last('notice')?.text === 'Join a room first.');
    expect(await browser.enter('Asha')).toHaveLength(6);
  });

  it('does not let anyone move the game along or act for someone else', async () => {
    const browser = await Browser.open();
    await browser.enter('Asha');
    browser.send({ type: 'settings', settings: { ...SETTINGS, fill: true } });
    browser.send({ type: 'start' });
    await browser.until(() => browser.last('game'));
    browser.send('{"type":"act","action":{"type":"advance"}}');
    browser.send('{"type":"act","action":{"type":"endParley"}}');
    browser.send('{"type":"act","action":{"type":"gather","seat":3,"take":"grain"}}');
    browser.send('{"type":"act","action":{"type":"tithe","seat":0,"points":99}}');
    const notices = () => browser.got.flatMap((m) => (m.type === 'notice' ? [m.text] : []));
    await browser.until(() => notices().length === 4);
    expect(notices()).toEqual([
      'That message made no sense to the server.',
      'That message made no sense to the server.',
      'You can only act for yourself.',
      'That message made no sense to the server.',
    ]);
  });

  it('slows down someone who writes too fast, and closes a connection that will not stop', async () => {
    const browser = await Browser.open();
    await browser.enter('Asha');
    for (let i = 0; i < 12; i++) browser.send({ type: 'chat', to: null, text: `line ${i}` });
    await browser.until(() => browser.last('notice')?.text === 'You are writing very fast. Wait a moment.');
    expect(browser.got.filter((m) => m.type === 'chats' && m.chats.length > 0)).toHaveLength(6);
    for (let i = 0; i < 300; i++) browser.send({ type: 'seen', step: i });
    await browser.until(() => browser.closed === 1008);
  });

  it('refuses a message far larger than any real one', async () => {
    const browser = await Browser.open();
    browser.send(`{"type":"chat","to":null,"text":"${'x'.repeat(20_000)}"}`);
    await browser.until(() => browser.closed === 1009);
  });

  it('limits guesses at room codes from one address, however many connections they use', async () => {
    let refused = '';
    for (let i = 0; i < 40 && !refused; i++) {
      const browser = await Browser.open();
      browser.send({ type: 'join', code: 'BCDFGH', name: 'Guess' });
      const { text } = await browser.until(() => browser.last('notice'));
      if (text === 'That is too many tries. Wait a minute.') refused = text;
      browser.socket.terminate();
    }
    expect(refused).toBe('That is too many tries. Wait a minute.');
  });
});
