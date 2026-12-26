import type { Action, PlayerView, SeatAction } from '@game/engine';
import { legalInView } from '@game/engine';
import { type Member, type RoomInfo, type RoomSettings, readCode, type ServerMessage, whyNoCode } from '@game/online';
import { noTimes, type Playtest, type ScreenReport } from '@game/records';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Room } from '../../apps/server/src/rooms/room.ts';
import { Rooms } from '../../apps/server/src/rooms/rooms.ts';

/** Someone at a browser. It keeps every message the room sends. */
class Guest {
  readonly got: ServerMessage[] = [];
  id = -1;
  readonly line = { send: (message: ServerMessage) => void this.got.push(message) };

  constructor(readonly name: string) {}

  join(room: Room): string | null {
    const entry = room.join(this.name, this.line, null);
    if ('reason' in entry) return entry.reason;
    this.id = entry.person;
    return null;
  }
  last<T extends ServerMessage['type']>(type: T): Extract<ServerMessage, { type: T }> | undefined {
    return this.got.findLast((message): message is Extract<ServerMessage, { type: T }> => message.type === type);
  }
  get key(): string {
    return this.last('joined')!.key;
  }
  get room(): RoomInfo {
    return this.got.findLast((m): m is Extract<ServerMessage, { type: 'room' | 'joined' }> => m.type === 'room' || m.type === 'joined')!
      .room;
  }
  get me(): Member {
    return this.room.members.find((member) => member.id === this.id)!;
  }
  get notices(): string[] {
    return this.got.flatMap((message) => (message.type === 'notice' ? [message.text] : []));
  }
  /** The table as this guest last saw it. */
  get view(): PlayerView {
    const message = this.got.findLast((m) => m.type === 'steps' || m.type === 'game')!;
    if (message.type === 'steps') return message.steps[message.steps.length - 1]!.view;
    if (message.type === 'game') return message.view;
    throw new Error('No game yet.');
  }
  get step(): number {
    const message = this.got.findLast((m) => m.type === 'steps' || m.type === 'game')!;
    if (message.type === 'steps') return message.steps[message.steps.length - 1]!.number;
    return message.type === 'game' ? message.step : 0;
  }
  /** The first thing this guest could legally do. */
  move(): SeatAction {
    return legalInView(this.view).find((action: Action): action is SeatAction => 'seat' in action)!;
  }
}

const SETTINGS: RoomSettings = {
  players: 4,
  fill: true,
  mode: 'full',
  housePowers: true,
  shortWorks: null,
  difficulty: 'easy',
  preset: '1.0',
  parleySeconds: 180,
  turnSeconds: 0,
};
const MINUTE = 60_000;

let emptied = 0;
/** What the room has written down, the newest edition last. */
let written: { playtest: Playtest; first: boolean }[] = [];
function gather(names: string[], settings: Partial<RoomSettings> = {}): { room: Room; guests: Guest[] } {
  const room = new Room(
    'BCDFGH',
    () => emptied++,
    (playtest, first) => void written.push({ playtest, first }),
  );
  const guests = names.map((name) => new Guest(name));
  for (const guest of guests) expect(guest.join(room)).toBeNull();
  room.changeSettings(guests[0]!.id, { ...SETTINGS, ...settings });
  return { room, guests };
}

/** Has every guest whose move it is do the first legal thing, until `done`. */
function playUntil(room: Room, guests: Guest[], done: (view: PlayerView) => boolean): void {
  for (let i = 0; i < 400; i++) {
    const { view } = guests[0]!;
    if (done(view)) return;
    const next = guests.find((guest) => {
      const seat = guest.me.seat!;
      if (view.phase === 'parley' || view.phase === 'commit' || view.phase === 'discard') return !view.ready[seat];
      return view.turn === seat;
    })!;
    const seat = next.me.seat!;
    const offer = view.offers.find((o) => o.to === seat);
    if (offer) room.act(next.id, { type: 'answer', seat, offer: offer.id, accept: false });
    else if (view.phase === 'parley') room.act(next.id, { type: 'ready', seat, ready: true });
    else if (view.phase === 'commit') room.act(next.id, { type: 'commit', seat, cards: [null, null, null, null, null], sluice: null });
    else room.act(next.id, next.move());
  }
  throw new Error('The game never got there.');
}

beforeEach(() => {
  vi.useFakeTimers();
  emptied = 0;
  written = [];
});
afterEach(() => vi.useRealTimers());

describe('coming in', () => {
  it('needs only a name, tidies it, and keeps names apart', () => {
    const { room, guests } = gather(['  Asha \u200b  Rao ', 'Ben']);
    expect(guests[1]!.room.members.map((m) => m.name)).toEqual(['Asha Rao', 'Ben']);
    expect(new Guest('BEN').join(room)).toBe('Someone here is already called BEN. Choose another name.');
    expect(new Guest(' \u200b ').join(room)).toBe('Type a name first.');
  });

  it('keeps marks and tags in a name as plain letters', () => {
    const { guests } = gather(['<b>Al</b>']);
    expect(guests[0]!.me.name).toBe('<b>Al</b>');
  });

  it('holds eight people, and grows the table to fit them', () => {
    const { room, guests } = gather(['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H']);
    expect(guests[0]!.room.settings.players).toBe(8);
    expect(new Guest('I').join(room)).toBe('This room is full. It holds 8 players.');
  });

  it('gives each person a key that nobody else is told', () => {
    const { guests } = gather(['Asha', 'Ben']);
    expect(guests[0]!.key).not.toBe(guests[1]!.key);
    expect(JSON.stringify(guests[1]!.got)).not.toContain(guests[0]!.key);
  });

  it('turns newcomers away once the game has begun', () => {
    const { room, guests } = gather(['Asha', 'Ben']);
    room.start(guests[0]!.id);
    expect(new Guest('Late').join(room)).toMatch(/already begun/);
  });
});

describe('the host', () => {
  it('alone may change settings, begin and remove players', () => {
    const { room, guests } = gather(['Asha', 'Ben', 'Cleo']);
    const [asha, ben, cleo] = guests as [Guest, Guest, Guest];
    room.changeSettings(ben.id, { ...SETTINGS, players: 7 });
    room.start(ben.id);
    room.remove(ben.id, cleo.id);
    expect(ben.notices).toEqual(['Only Asha can change the settings.', 'Only Asha can begin the game.', 'Only Asha can remove a player.']);
    expect(ben.room).toMatchObject({ stage: 'lobby', settings: { players: 4 } });
    room.remove(asha.id, cleo.id);
    expect(cleo.last('gone')).toEqual({ type: 'gone', reason: 'The host has removed you from this room.', seatKept: false });
    expect(ben.room.members.map((m) => m.name)).toEqual(['Asha', 'Ben']);
  });

  it('is followed by the next player on leaving, and after half a minute on dropping out', () => {
    const { room, guests } = gather(['Asha', 'Ben', 'Cleo']);
    const [asha, ben, cleo] = guests as [Guest, Guest, Guest];
    room.leave(asha.id);
    expect(cleo.room.host).toBe(ben.id);
    room.dropped(ben.id, ben.line);
    vi.advanceTimersByTime(20_000);
    expect(cleo.room.host).toBe(ben.id);
    vi.advanceTimersByTime(20_000);
    expect(cleo.room.host).toBe(cleo.id);
  });

  it('cannot begin with empty seats unless the computer fills them', () => {
    const { room, guests } = gather(['Asha', 'Ben'], { fill: false });
    room.start(guests[0]!.id);
    expect(guests[0]!.notices).toEqual(['2 seats are still empty. Wait for more players, or let the computer fill the empty seats.']);
    room.changeSettings(guests[0]!.id, SETTINGS);
    room.start(guests[0]!.id);
    expect(guests[1]!.room.stage).toBe('playing');
    expect(guests[1]!.view.players).toHaveLength(4);
  });
});

describe('Houses', () => {
  it('can be asked for once each, and are given', () => {
    const { room, guests } = gather(['Asha', 'Ben']);
    const [asha, ben] = guests as [Guest, Guest];
    room.chooseHouse(asha.id, 'suvan');
    room.chooseHouse(ben.id, 'suvan');
    expect(ben.notices).toEqual(['Asha has already chosen Suvan.']);
    room.chooseHouse(ben.id, 'kesh');
    room.start(asha.id);
    expect(asha.view.players.slice(0, 2).map((p) => p.house)).toEqual(['suvan', 'kesh']);
  });
});

describe('a player who drops out', () => {
  it('gets the seat back with the key, and nobody else does', () => {
    const { room, guests } = gather(['Asha', 'Ben']);
    const [asha, ben] = guests as [Guest, Guest];
    room.start(asha.id);
    room.dropped(ben.id, ben.line);
    expect(asha.room.members[1]).toMatchObject({ here: false, replaced: false });
    expect(room.rejoin('made up', ben.line, null)).toEqual({ reason: 'Your seat in this room is gone.' });
    const again = new Guest('Ben');
    expect(room.rejoin(ben.key, again.line, null)).toEqual({ person: ben.id });
    expect(again.last('game')!.view.viewer).toBe(1);
    expect(asha.room.members[1]).toMatchObject({ here: true });
  });

  it('is replaced by the computer after ten minutes, until they return', () => {
    const { room, guests } = gather(['Asha', 'Ben', 'Cleo', 'Dev']);
    const [asha, ben, ...rest] = guests as [Guest, Guest, Guest, Guest];
    room.start(asha.id);
    // Play until everything waits for Ben.
    playUntil(room, [asha, ...rest, ben], (view) => view.turn === 1);
    room.dropped(ben.id, ben.line);
    const before = asha.step;
    vi.advanceTimersByTime(10 * MINUTE - 1000);
    expect(asha.step).toBe(before);
    vi.advanceTimersByTime(2000);
    expect(asha.room.members[1]).toMatchObject({ replaced: true });
    expect(asha.step).toBeGreaterThan(before);
    expect(asha.view.turn).not.toBe(1);

    const again = new Guest('Ben');
    room.rejoin(ben.key, again.line, null);
    expect(asha.room.members[1]).toMatchObject({ here: true, replaced: false });
    again.id = ben.id;
    playUntil(room, [asha, ...rest, again], (view) => view.turn === 1);
    const waiting = asha.step;
    vi.advanceTimersByTime(MINUTE);
    expect(asha.step).toBe(waiting);
    room.act(again.id, again.move());
    expect(asha.step).toBeGreaterThan(waiting);
  });

  it('stops the game when nobody is left watching, and starts it when someone returns', () => {
    const { room, guests } = gather(['Asha', 'Ben']);
    const [asha, ben] = guests as [Guest, Guest];
    room.start(asha.id);
    playUntil(room, [asha, ben], (view) => view.turn === 1);
    room.dropped(ben.id, ben.line);
    room.dropped(asha.id, asha.line);
    vi.advanceTimersByTime(60 * MINUTE);
    const again = new Guest('Asha');
    room.rejoin(asha.key, again.line, null);
    expect(again.view.turn).toBe(1);
    // Ben's ten minutes start afresh now that someone is waiting for him.
    vi.advanceTimersByTime(9 * MINUTE);
    expect(again.view.turn).toBe(1);
    vi.advanceTimersByTime(2 * MINUTE);
    expect(again.view.turn).not.toBe(1);
  });

  it('does not leave the others waiting when the last one here has gone for good', () => {
    const { room, guests } = gather(['Asha', 'Ben']);
    const [asha, ben] = guests as [Guest, Guest];
    room.start(asha.id);
    playUntil(room, [asha, ben], (view) => view.turn === 1);
    room.dropped(asha.id, asha.line);
    room.leave(ben.id);
    const again = new Guest('Asha');
    room.rejoin(asha.key, again.line, null);
    expect(again.view.turn).not.toBe(1);
    expect(emptied).toBe(0);
    room.leave(asha.id);
    expect(emptied).toBe(1);
  });

  it('stops playing in the old window when a new one is opened', () => {
    const { room, guests } = gather(['Asha', 'Ben']);
    const [asha] = guests as [Guest, Guest];
    const second = new Guest('Asha');
    room.rejoin(asha.key, second.line, null);
    expect(asha.last('gone')).toMatchObject({ seatKept: true });
    // The old window's connection closes a moment later. The seat belongs to the new one.
    room.dropped(asha.id, asha.line);
    expect(guests[1]!.room.members[0]).toMatchObject({ here: true });
  });

  it('loses a seat in the lobby after ten minutes', () => {
    const { room, guests } = gather(['Asha', 'Ben']);
    room.dropped(guests[1]!.id, guests[1]!.line);
    vi.advanceTimersByTime(11 * MINUTE);
    expect(guests[0]!.room.members.map((m) => m.name)).toEqual(['Asha']);
  });
});

describe('playing', () => {
  it('lets nobody act for someone else', () => {
    const { room, guests } = gather(['Asha', 'Ben']);
    const [asha, ben] = guests as [Guest, Guest];
    room.start(asha.id);
    playUntil(room, [asha, ben], (view) => view.turn === 0);
    room.act(ben.id, asha.move());
    expect(ben.notices).toEqual(['You can only act for yourself.']);
    expect(asha.view.turn).toBe(0);
  });

  it('sends each player their own view, and tells nobody when a rival moves cards about in secret', () => {
    const { room, guests } = gather(['Asha', 'Ben', 'Cleo', 'Dev']);
    const [asha, ben] = guests as [Guest, Guest, Guest, Guest];
    room.start(asha.id);
    playUntil(room, guests, (view) => view.phase === 'commit');
    const before = ben.got.length;
    const strength = asha.view.own!.hand[0]!;
    room.act(asha.id, { type: 'putCard', seat: 0, tier: 1, strength, side: 'W' });
    expect(asha.view.own!.commit.cards[0]).toEqual({ strength, side: 'W' });
    expect(ben.got).toHaveLength(before);
    for (const [seat, guest] of guests.entries()) expect(guest.view.viewer).toBe(seat);
  });

  it('takes the same people back to the lobby for another game', () => {
    const { room, guests } = gather(['Asha', 'Ben'], { mode: 'first-flood', housePowers: false, players: 4 });
    const [asha, ben] = guests as [Guest, Guest];
    room.start(asha.id);
    room.again(asha.id);
    expect(asha.room.stage).toBe('playing');
    playUntil(room, [asha, ben], (view) => view.phase === 'finished');
    expect(ben.room.stage).toBe('finished');
    room.again(ben.id);
    expect(ben.notices.at(-1)).toBe('Only Asha can set up another game.');
    room.again(asha.id);
    expect(ben.room.stage).toBe('lobby');
    room.start(asha.id);
    expect(ben.view.flood).toBe(0);
  });
});

describe('the record of a finished game', () => {
  const over = (view: PlayerView) => view.phase === 'finished';
  const report = (works: number, seconds: number, ...lookedUp: string[]): ScreenReport => ({
    times: [{ ...noTimes(), works }],
    seconds,
    lookedUp,
  });
  const said = { enjoyment: 9, again: true, price: 2000, remove: 'Nothing', quote: 'Lovely.' };

  it('is written down once, by the server, without names or anything that was said', () => {
    const { room, guests } = gather(['Ashalata', 'Benedict'], { mode: 'first-flood' });
    const [asha, ben] = guests as [Guest, Guest];
    room.start(asha.id);
    room.chat(asha.id, null, 'A secret word');
    vi.advanceTimersByTime(90_000);
    playUntil(room, guests, over);
    room.chat(ben.id, null, 'Well played');
    expect(written).toHaveLength(1);
    const { playtest, first } = written[0]!;
    expect(first).toBe(true);
    expect(playtest).toMatchObject({
      place: 'online',
      mode: 'first-flood',
      level: 'easy',
      demo: false,
      winners: asha.view.result!.winners,
    });
    expect(playtest.players.map((player) => player.bot)).toEqual([false, false, true, true]);
    expect(playtest.players.map((player) => player.total)).toEqual(asha.view.players.map((player) => player.points));
    expect(playtest.minutes).toBeGreaterThanOrEqual(1.5);
    expect(JSON.stringify(playtest)).not.toMatch(/Ashalata|Benedict|secret|Well played/);
  });

  it('takes the middle of what the screens measured, and what each player says afterwards', () => {
    const { room, guests } = gather(['A', 'B', 'C'], { mode: 'first-flood' });
    const [a, b, c] = guests as [Guest, Guest, Guest];
    room.report(a.id, report(10, 60));
    room.start(a.id);
    room.answer(b.id, said);
    expect(written).toEqual([]);
    playUntil(room, guests, over);
    room.report(a.id, report(60, 600, 'ties'));
    room.report(b.id, report(90, 660));
    room.report(c.id, report(300, 1200, 'levees'));
    room.answer(b.id, { ...said, enjoyment: 2 });
    room.answer(b.id, said);
    const { playtest, first } = written.at(-1)!;
    expect(first).toBe(false);
    expect(written.every((each) => each.playtest.id === playtest.id)).toBe(true);
    expect(playtest).toMatchObject({ minutes: 11, remove: ['Nothing'], quotes: ['Lovely.'] });
    expect(playtest.times[0]!.works).toBe(90);
    expect(playtest.rules.map((each) => each.rule)).toEqual(['ties', 'levees']);
    expect(playtest.players[b.me.seat!]).toMatchObject({ enjoyment: 9, again: true, price: 2000 });
    expect(playtest.players[a.me.seat!]).toMatchObject({ enjoyment: null, again: null, price: null });
  });

  it('still belongs to its own game when the table has moved on to another', () => {
    const { room, guests } = gather(['A', 'B'], { mode: 'first-flood' });
    const [a, b] = guests as [Guest, Guest];
    room.start(a.id);
    playUntil(room, guests, over);
    const seat = b.me.seat!;
    room.again(a.id);
    room.answer(b.id, said);
    expect(written.at(-1)!.playtest.players[seat]!.enjoyment).toBe(9);
    room.start(a.id);
    playUntil(room, guests, over);
    const ids = new Set(written.map((each) => each.playtest.id));
    expect(ids.size).toBe(2);
    expect(written.filter((each) => each.first)).toHaveLength(2);
    expect(written.at(-1)!.playtest.players[seat]!.enjoyment).toBeNull();
  });

  it('counts a seat as the computer’s when the computer had to finish the game in it', () => {
    const { room, guests } = gather(['A', 'B'], { mode: 'first-flood' });
    const [a, b] = guests as [Guest, Guest];
    room.start(a.id);
    const seat = b.me.seat!;
    room.leave(b.id);
    playUntil(room, [a], over);
    expect(written[0]!.playtest.players[seat]!.bot).toBe(true);
    room.answer(b.id, said);
    expect(written).toHaveLength(1);
  });
});

describe('clocks', () => {
  it('starts the Parley clock when every screen has caught up, and ends Parley when it runs out', () => {
    const { room, guests } = gather(['Asha', 'Ben'], { parleySeconds: 60 });
    const [asha, ben] = guests as [Guest, Guest];
    room.start(asha.id);
    playUntil(room, [asha, ben], (view) => view.phase === 'parley');
    expect(ben.last('clock')!.clock).toEqual({ kind: 'parley', seats: [], left: null });
    room.seen(asha.id, asha.step);
    expect(ben.last('clock')!.clock!.left).toBeNull();
    room.seen(ben.id, ben.step);
    expect(ben.last('clock')!.clock!.left).toBe(60_000);
    vi.advanceTimersByTime(59_000);
    expect(ben.view.phase).toBe('parley');
    vi.advanceTimersByTime(2000);
    expect(ben.view.phase).toBe('commit');
    expect(ben.last('clock')!.clock).toBeNull();
  });

  it('does not wait for ever for a slow screen', () => {
    const { room, guests } = gather(['Asha', 'Ben']);
    room.start(guests[0]!.id);
    playUntil(room, guests, (view) => view.phase === 'parley');
    vi.advanceTimersByTime(41_000);
    expect(guests[0]!.last('clock')!.clock!.left).toBe(180_000);
  });

  it('ends Parley early when everyone is done', () => {
    const { room, guests } = gather(['Asha', 'Ben']);
    room.start(guests[0]!.id);
    playUntil(room, guests, (view) => view.phase === 'parley');
    playUntil(room, guests, (view) => view.phase !== 'parley');
    expect(guests[0]!.view.phase).toBe('commit');
  });

  it('decides for a player whose time runs out, but only if the host has set a limit', () => {
    const { room, guests } = gather(['Asha', 'Ben'], { turnSeconds: 45 });
    const [asha, ben] = guests as [Guest, Guest];
    room.start(asha.id);
    playUntil(room, [asha, ben], (view) => view.turn === 0);
    room.seen(asha.id, asha.step);
    expect(ben.last('clock')!.clock).toMatchObject({ kind: 'turn', seats: [0], left: 45_000 });
    const before = asha.step;
    vi.advanceTimersByTime(46_000);
    expect(asha.step).toBeGreaterThan(before);
    expect(asha.notices).toEqual(['Your time ran out, so the computer finished this for you.']);
  });

  it('locks the cards already laid down when time runs out', () => {
    const { room, guests } = gather(['Asha', 'Ben', 'Cleo', 'Dev'], { turnSeconds: 45 });
    const [asha, ben, cleo, dev] = guests as [Guest, Guest, Guest, Guest];
    room.start(asha.id);
    playUntil(room, guests, (view) => view.phase === 'commit');
    const strength = asha.view.own!.hand[0]!;
    room.act(asha.id, { type: 'putCard', seat: 0, tier: 1, strength, side: 'E' });
    for (const guest of [ben, cleo, dev])
      room.act(guest.id, { type: 'commit', seat: guest.me.seat!, cards: [null, null, null, null, null], sluice: null });
    for (const guest of guests) room.seen(guest.id, guest.step);
    vi.advanceTimersByTime(46_000);
    const reveal = asha.got
      .flatMap((message) => (message.type === 'steps' ? message.steps : []))
      .flatMap((step) => step.events)
      .find((event) => event.type === 'tierResolved' && event.reveal.tier === 1);
    expect(JSON.stringify(reveal)).toContain(`"strength":${strength}`);
  });
});

describe('talking', () => {
  it('reaches everyone, or in Parley one player alone', () => {
    const { room, guests } = gather(['Asha', 'Ben', 'Cleo', 'Dev']);
    const [asha, ben, cleo] = guests as [Guest, Guest, Guest, Guest];
    room.chat(ben.id, null, '  hello \n <i>there</i> ');
    expect(cleo.last('chats')!.chats).toMatchObject([{ from: { name: 'Ben' }, to: null, text: 'hello <i>there</i>' }]);
    room.chat(ben.id, asha.id, 'psst');
    expect(ben.notices).toEqual(['Private messages are for Parley. Now everyone reads what you write.']);
    room.start(asha.id);
    playUntil(room, guests, (view) => view.phase === 'parley');
    room.chat(ben.id, asha.id, 'push west with me');
    expect(asha.last('chats')!.chats).toMatchObject([{ from: { name: 'Ben' }, to: { name: 'Asha' }, text: 'push west with me' }]);
    expect(JSON.stringify(cleo.got)).not.toContain('push west with me');
    // Someone who comes back is not shown it either.
    const again = new Guest('Cleo');
    room.rejoin(cleo.key, again.line, null);
    expect(again.last('chats')!.chats.map((chat) => chat.text)).toEqual(['hello <i>there</i>']);
  });

  it('cuts long messages short and forgets the oldest', () => {
    const { room, guests } = gather(['Asha', 'Ben']);
    room.chat(guests[0]!.id, null, 'x'.repeat(500));
    expect(guests[1]!.last('chats')!.chats[0]!.text).toHaveLength(300);
    for (let i = 0; i < 120; i++) room.chat(guests[0]!.id, null, `line ${i}`);
    const again = new Guest('Ben');
    room.rejoin(guests[1]!.key, again.line, null);
    expect(again.last('chats')!.chats).toHaveLength(100);
  });
});

describe('many rooms', () => {
  it('have different codes without vowels, and close after a day without use', () => {
    const rooms = new Rooms();
    const codes = new Set<string>();
    for (let i = 0; i < 60; i++) {
      const entry = rooms.create('Asha', new Guest('Asha').line, null);
      if ('reason' in entry) throw new Error(entry.reason);
      codes.add(entry.room.code);
      expect(entry.room.code).toMatch(/^[B-DF-HJ-NP-TV-Z2-9]{6}$/);
    }
    expect(codes.size).toBe(60);
    const guest = new Guest('Ben');
    const [code] = codes;
    const entry = rooms.join(` ${code!.slice(0, 3).toLowerCase()}-${code!.slice(3)} `, 'Ben', guest.line, null);
    if ('reason' in entry) throw new Error(entry.reason);
    vi.advanceTimersByTime(23 * 60 * MINUTE);
    expect(rooms.size).toBe(60);
    entry.room.lastUsed = Date.now();
    vi.advanceTimersByTime(2 * 60 * MINUTE);
    expect(rooms.size).toBe(1);
    vi.advanceTimersByTime(24 * 60 * MINUTE);
    expect(rooms.size).toBe(0);
    expect(guest.last('gone')!.reason).toMatch(/nobody had used it for 24 hours/);
    rooms.close();
  });

  it('says what is wrong with something that cannot be a code', () => {
    expect(readCode('bcd-fgh')).toBe('BCDFGH');
    expect(whyNoCode(' ')).toBe('Type the code first. A code has 6 letters and numbers.');
    expect(whyNoCode('BCD')).toBe('That is not a whole code. A code has 6 letters and numbers.');
    expect(readCode('abcdef')).toBeNull();
    expect(whyNoCode('abcdef')).toBe('No room has that code. Codes leave out A, E, I, L, O, U, 0 and 1.');
  });

  it('says so when a code leads nowhere', () => {
    const rooms = new Rooms();
    expect(rooms.join('BCDFGH', 'Ben', new Guest('Ben').line, null)).toMatchObject({
      reason: expect.stringMatching(/no room with that code/),
    });
    expect(rooms.join('nonsense', 'Ben', new Guest('Ben').line, null)).toHaveProperty('reason');
    rooms.close();
  });
});
