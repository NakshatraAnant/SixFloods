import { emptyPlaytest, noTimes, type Playtest, withReports } from '@game/records';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LocalGame, type LocalSetup } from '../../apps/web/src/game/local.ts';
import { Stopwatch } from '../../apps/web/src/game/stopwatch.ts';
import type * as OutboxModule from '../../apps/web/src/outbox.ts';
import { changeSettings } from '../../apps/web/src/settings.ts';

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const wait = (seconds: number) => vi.advanceTimersByTime(seconds * 1000);

describe('The stopwatch', () => {
  it('measures each part of each flood, and the whole game', () => {
    const watch = new Stopwatch();
    watch.start();
    watch.at(0, null);
    wait(20);
    watch.at(1, 'works');
    wait(30);
    watch.at(1, 'works');
    wait(15);
    watch.at(1, 'river');
    wait(8);
    watch.at(1, null);
    wait(2);
    watch.at(2, 'works');
    wait(5);
    watch.stop();
    wait(100);
    expect(watch.report()).toEqual({
      times: [
        { ...noTimes(), works: 45, river: 8 },
        { ...noTimes(), works: 5 },
      ],
      seconds: 80,
      lookedUp: [],
    });
  });

  it('carries on after a refresh', () => {
    const first = new Stopwatch();
    first.start();
    first.at(1, 'works');
    wait(10);
    first.at(1, 'works');
    first.lookedUp('ties');
    const second = new Stopwatch(JSON.parse(JSON.stringify(first.notes)));
    wait(500);
    second.start();
    second.at(1, 'works');
    wait(10);
    expect(second.report()).toEqual({ times: [{ ...noTimes(), works: 20 }], seconds: 20, lookedUp: ['ties'] });
  });

  it('counts a glance at another page, but not an hour away from the game', () => {
    let changed = () => {};
    const page = { hidden: false, addEventListener: (_: string, job: () => void) => (changed = job), removeEventListener: () => {} };
    vi.stubGlobal('document', page);
    const away = (seconds: number) => {
      page.hidden = true;
      changed();
      wait(seconds);
      page.hidden = false;
      changed();
    };
    const watch = new Stopwatch();
    watch.start();
    watch.at(1, 'parley');
    wait(10);
    away(60);
    wait(10);
    away(3600);
    wait(10);
    expect(watch.report().times[0]!.parley).toBe(90);
  });

  it('says nothing about floods this screen did not see from the beginning', () => {
    const watch = new Stopwatch(undefined, 2);
    watch.start();
    watch.at(2, 'works');
    wait(10);
    watch.at(3, 'works');
    wait(10);
    const report = watch.report();
    expect(report).toEqual({ times: [noTimes(), noTimes(), { ...noTimes(), works: 10 }], seconds: null, lookedUp: [] });
    const game = { ...emptyPlaytest('a', '2026-12-25', 4), minutes: 12 };
    expect(withReports(game, [report]).minutes).toBe(12);
  });
});

describe('A game on one device', () => {
  const setup: LocalSetup = {
    seats: [{ name: 'Ashalata', bot: false }, ...['Ben', 'Cleo', 'Dev'].map((name) => ({ name, bot: true }))],
    mode: 'first-flood',
    housePowers: false,
    shortWorks: false,
    difficulty: 'easy',
    preset: '1.0',
  };
  /** Does the first legal thing whenever the game waits for the person. */
  function playOut(game: LocalGame) {
    game.start();
    for (let i = 0; i < 3000 && game.getShown().view.phase !== 'finished'; i++) {
      const { view, resting, moment } = game.getShown();
      if (resting) game.goOn();
      else if (moment || view.turn !== 0) {
        if (view.phase === 'parley' && !view.ready[0]) game.act({ type: 'ready', seat: 0, ready: true });
        else if (view.phase === 'commit' && !view.ready[0]) game.act({ type: 'lock', seat: 0 });
        else if (view.phase === 'discard' && !view.ready[0]) {
          const hand = [...view.own!.hand];
          game.act({ type: 'discard', seat: 0, cards: hand.slice(view.rules.handLimit) });
        }
      } else if (view.phase === 'setup') {
        for (let district = 0; district < 20 && game.act({ type: 'place', seat: 0, district }); district++);
      } else game.act({ type: 'gather', seat: 0, take: 'grain' });
      vi.advanceTimersByTime(3000);
    }
    vi.advanceTimersByTime(20_000);
  }

  it('is written down when it ends, without the player’s name, and sent', async () => {
    const sent: { path: string; body: Playtest }[] = [];
    vi.stubGlobal('fetch', async (path: string, options: { body: string }) => {
      sent.push({ path, body: JSON.parse(options.body) });
      return { ok: true, status: 200, json: async () => ({ ok: true }) };
    });
    const game = new LocalGame(setup, 'kept');
    expect(game.record()).toBeNull();
    playOut(game);
    const record = game.record()!;
    expect(record.players.map((player) => player.bot)).toEqual([false, true, true, true]);
    expect(record.players.map((player) => player.total)).toEqual(game.getShown().view.players.map((player) => player.points));
    expect(record.times).toHaveLength(4);
    for (const flood of record.times) for (const seconds of Object.values(flood)) expect(seconds).toBeGreaterThan(0);
    expect(JSON.stringify(record)).not.toContain('Ashalata');
    await vi.advanceTimersByTimeAsync(10);
    expect(sent).toEqual([{ path: '/api/games', body: record }]);

    game.answer(0, { enjoyment: 6, again: false, price: null, remove: '', quote: 'Too long.' });
    await vi.advanceTimersByTimeAsync(10);
    expect(sent.at(-1)!.body).toMatchObject({ id: record.id, quotes: ['Too long.'] });
    expect(sent.at(-1)!.body.players[0]).toMatchObject({ enjoyment: 6, again: false, price: null });
    expect(game.answered()).toEqual([0]);
    game.close();
  });

  it('is not sent when the player has said no', async () => {
    const fetched = vi.fn();
    vi.stubGlobal('fetch', fetched);
    changeSettings({ sendGames: false });
    const game = new LocalGame(setup, 'private');
    playOut(game);
    await vi.advanceTimersByTimeAsync(10);
    expect(game.record()).not.toBeNull();
    expect(fetched).not.toHaveBeenCalled();
    changeSettings({ sendGames: true });
    game.close();
  });
});

describe('The outbox', () => {
  const game = (id: string, changes: Partial<Playtest> = {}): Playtest => ({ ...emptyPlaytest(id, '2026-12-25', 4), ...changes });
  let box: typeof OutboxModule;
  /** What the server answers, and what it was sent. */
  let answer: (path: string, body: Playtest) => { status: number; body?: unknown } | null;
  let sent: string[];

  beforeEach(async () => {
    vi.resetModules();
    box = await import('../../apps/web/src/outbox.ts');
    sent = [];
    answer = (_, body) => ({ status: 200, body });
    vi.stubGlobal('fetch', async (path: string, options: { body: string }) => {
      const body = JSON.parse(options.body) as Playtest;
      sent.push(`${path} ${body.id} ${body.city}`);
      const given = answer(path, body);
      if (!given) throw new TypeError('No connection');
      return { ok: given.status < 300, status: given.status, json: async () => given.body ?? {} };
    });
  });
  const left = () => box.peek().waiting.map((each) => each.playtest.id);

  it('keeps a record while there is no connection, and sends it when there is', async () => {
    answer = () => null;
    box.post('studio', game('a'));
    await vi.advanceTimersByTimeAsync(1);
    expect(left()).toEqual(['a']);
    expect(box.peek().held).toBe('unreachable');
    const taken: string[] = [];
    box.onTaken((playtest) => taken.push(playtest.id));
    answer = (_, body) => ({ status: 200, body });
    await vi.advanceTimersByTimeAsync(21_000);
    expect(left()).toEqual([]);
    expect(box.peek().held).toBeNull();
    expect(taken).toEqual(['a']);
    expect(sent).toEqual(['/api/studio/playtests a ', '/api/studio/playtests a ']);
  });

  it('waits for the key, but lets other games through meanwhile', async () => {
    answer = (path) => (path.includes('studio') ? { status: 401 } : { status: 200 });
    box.post('studio', game('a'));
    box.post('games', game('b'));
    await vi.advanceTimersByTimeAsync(5);
    expect(left()).toEqual(['a']);
    expect(box.peek().held).toBe('locked');
  });

  it('keeps a playtest the server will not take, with the reason, and lets a game go', async () => {
    answer = () => ({ status: 422, body: { error: 'Two players have the same House.' } });
    box.post('studio', game('a'));
    box.post('games', game('b'));
    await vi.advanceTimersByTimeAsync(5);
    expect(box.peek().waiting).toMatchObject([{ playtest: { id: 'a' }, refused: 'Two players have the same House.' }]);
    const before = sent.length;
    await vi.advanceTimersByTimeAsync(60_000);
    expect(sent).toHaveLength(before);
    answer = (_, body) => ({ status: 200, body });
    box.post('studio', game('a', { city: 'Pune' }));
    await vi.advanceTimersByTimeAsync(5);
    expect(left()).toEqual([]);
  });

  it('sends a newer edition that came while the older one was on its way', async () => {
    let first = true;
    answer = (_, body) => {
      if (first) box.post('studio', game('a', { city: 'Newer' }));
      first = false;
      return { status: 200, body };
    };
    box.post('studio', game('a', { city: 'Older' }));
    await vi.advanceTimersByTimeAsync(5);
    expect(sent).toEqual(['/api/studio/playtests a Older', '/api/studio/playtests a Newer']);
    expect(left()).toEqual([]);
  });
});
