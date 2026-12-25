import { randomBytes } from 'node:crypto';
import { spareNames } from '@game/bots';
import { count, HOUSES, type HouseId, PRESETS, RULES } from '@game/data';
import type { Seat, SeatAction } from '@game/engine';
import {
  CHAT_LENGTH,
  CHATS_KEPT,
  type ChatMessage,
  NAME_LENGTH,
  RETURN_MINUTES,
  type RoomClock,
  type RoomInfo,
  type RoomSettings,
  type ServerMessage,
  tidyText,
} from '@game/online';
import { type Answers, type Playtest, type ScreenReport, withAnswers, withReports } from '@game/records';
import { Table } from './table.ts';

/** Writes down a finished game, or a newer edition of its record. */
export type Keep = (playtest: Playtest, first: boolean) => void;

/** The way to one browser. */
export interface Line {
  send(message: ServerMessage): void;
}

interface Person {
  id: number;
  key: string;
  name: string;
  house: HouseId | null;
  seat: Seat | null;
  /** Null while they are away. */
  line: Line | null;
  replaced: boolean;
  /** The last step sent to them, and the last their screen has shown. */
  sent: number;
  seen: number;
}

/** A finished game as it was written down, and what its players have added since. */
interface Finished {
  record: Playtest;
  seats: Map<number, Seat>;
  reports: Map<number, ScreenReport>;
  answers: Map<number, Answers>;
}

interface Timing extends Pick<RoomClock, 'kind' | 'seats'> {
  /** Changes when a new decision comes up, so that each gets its own time. */
  about: string;
  length: number;
  /** Screens must have shown this step before the clock starts. */
  step: number;
  ends: number | null;
}

const MINUTE = 60_000;
const RETURN = RETURN_MINUTES * MINUTE;
/** A host who drops out for a moment is still the host. */
const HOST_GRACE = 30_000;
/** The longest a shared clock waits for slow screens before it starts anyway. */
const CATCH_UP = 40_000;

const USUAL: RoomSettings = {
  players: 5,
  fill: true,
  mode: 'first-flood',
  housePowers: false,
  shortWorks: null,
  difficulty: 'easy',
  preset: '1.0',
  parleySeconds: RULES.parleySeconds as RoomSettings['parleySeconds'],
  turnSeconds: 0,
};

/** People who have come together with a code: who they are, what they have chosen, and the game they play. */
export class Room {
  /** When someone last did anything here. */
  lastUsed = Date.now();
  private people: Person[] = [];
  private host = 0;
  private nextId = 1;
  private settings: RoomSettings = USUAL;
  private chats: ChatMessage[] = [];
  private table: Table | null = null;
  private timing: Timing | null = null;
  /** When the game began. */
  private begun = 0;
  /** The last game that came to an end here. Its players may still be reading the final scores. */
  private finished: Finished | null = null;
  private readonly timers = new Map<string, NodeJS.Timeout>();

  constructor(
    readonly code: string,
    /** Called when nobody is left who could come back. */
    private readonly onEmpty: () => void,
    private readonly keep: Keep = () => {},
  ) {}

  // ------------------------------------------------------------ Coming and going

  /** Lets someone in, or says why not. */
  join(typed: string, line: Line, share: string | null): { person: number } | { reason: string } {
    const name = tidyText(typed, NAME_LENGTH);
    if (!name) return { reason: 'Type a name first.' };
    if (this.table)
      return {
        reason: 'This game has already begun. If you were playing, open the link in the browser you used before to get your seat back.',
      };
    if (this.people.length >= RULES.maxPlayers) return { reason: `This room is full. It holds ${RULES.maxPlayers} players.` };
    if (this.people.some((p) => p.name.toLowerCase() === name.toLowerCase()))
      return { reason: `Someone here is already called ${name}. Choose another name.` };
    const person: Person = {
      id: this.nextId++,
      key: randomBytes(18).toString('base64url'),
      name,
      house: null,
      seat: null,
      line: null,
      replaced: false,
      sent: 0,
      seen: 0,
    };
    this.people.push(person);
    if (this.people.length === 1) this.host = person.id;
    this.settings = { ...this.settings, players: Math.max(this.settings.players, this.people.length) };
    this.welcome(person, line, share);
    return { person: person.id };
  }

  /** Gives someone their seat back. */
  rejoin(key: string, line: Line, share: string | null): { person: number } | { reason: string } {
    const person = this.people.find((p) => p.key === key);
    if (!person) return { reason: 'Your seat in this room is gone.' };
    if (person.line && person.line !== line) {
      person.line.send({ type: 'gone', reason: 'You have opened this room in another window, so this one has stopped.', seatKept: true });
    }
    this.welcome(person, line, share);
    return { person: person.id };
  }

  private welcome(person: Person, line: Line, share: string | null): void {
    // After everyone had dropped out, those still missing get their full time to come back.
    if (this.people.every((p) => !p.line)) for (const other of this.people) if (other !== person) this.waitFor(other);
    person.line = line;
    person.replaced = false;
    this.cancel(`return ${person.id}`);
    if (person.id === this.host) this.cancel('host');
    line.send({ type: 'joined', you: person.id, key: person.key, room: this.info(), share });
    line.send({ type: 'chats', chats: this.chats.filter((chat) => !chat.to || chat.to.id === person.id || chat.from.id === person.id) });
    if (this.table && person.seat !== null) {
      person.sent = person.seen = this.table.steps;
      line.send({
        type: 'game',
        step: this.table.steps,
        view: this.table.viewFor(person.seat),
        history: this.table.historyFor(person.seat),
      });
      line.send({ type: 'clock', clock: this.clock() });
    }
    this.tellRoom(person);
    // The game may have stood still because nobody was here.
    this.carryOn();
  }

  /** The connection was lost. The seat stays theirs. */
  dropped(id: number, line: Line): void {
    const person = this.find(id);
    // An old connection may close after a new one has taken its place.
    if (!person || person.line !== line) return;
    person.line = null;
    this.waitFor(person);
    if (person.id === this.host) this.later('host', HOST_GRACE, () => this.passHost());
    this.tellRoom();
    this.checkClock();
  }

  /** They have gone for good, or the host has removed them. In a game, the computer plays on in their seat. */
  leave(id: number): void {
    const person = this.find(id);
    if (!person) return;
    this.people = this.people.filter((p) => p !== person);
    this.cancel(`return ${id}`);
    if (this.people.length === 0) {
      this.close();
      this.onEmpty();
      return;
    }
    if (id === this.host) this.passHost();
    this.tellRoom();
    this.carryOn();
  }

  remove(by: number, id: number): void {
    const person = this.find(id);
    if (!person || by === id || !this.isHost(by, 'remove a player')) return;
    person.line?.send({ type: 'gone', reason: 'The host has removed you from this room.', seatKept: false });
    this.leave(id);
  }

  /** How long a seat is kept for someone who is away. */
  private waitFor(person: Person): void {
    this.later(`return ${person.id}`, RETURN, () => {
      if (!this.table) {
        this.leave(person.id);
        return;
      }
      // With nobody watching, the game stands still.
      if (this.people.every((p) => !p.line)) return;
      person.replaced = true;
      this.tellRoom();
      this.carryOn();
    });
  }

  private passHost(): void {
    this.cancel('host');
    const next = this.people.find((p) => p.line) ?? this.people[0];
    if (!next || next.id === this.host) return;
    this.host = next.id;
    this.tellRoom();
  }

  // ------------------------------------------------------------ The lobby

  changeSettings(by: number, settings: RoomSettings): void {
    if (this.table || !this.isHost(by, 'change the settings')) return;
    this.settings = { ...settings, players: Math.max(settings.players, this.people.length) };
    this.tellRoom();
  }

  chooseHouse(id: number, house: HouseId | null): void {
    const person = this.find(id);
    if (!person || this.table) return;
    const other = house && this.people.find((p) => p !== person && p.house === house);
    if (other) {
      this.notice(id, `${other.name} has already chosen ${HOUSES[house].name}.`);
      return;
    }
    person.house = house;
    this.tellRoom();
  }

  start(by: number): void {
    if (this.table || !this.isHost(by, 'begin the game')) return;
    const { players, fill, mode, housePowers, shortWorks, difficulty, preset } = this.settings;
    const empty = players - this.people.length;
    if (empty > 0 && !fill) {
      const seats = empty === 1 ? 'One seat is' : `${count(empty, 'seat')} are`;
      this.notice(by, `${seats} still empty. Wait for more players, or let the computer fill the empty seats.`);
      return;
    }
    const bots = spareNames(this.people.map((p) => p.name)).slice(0, Math.max(0, empty));
    this.people.forEach((person, seat) => {
      person.seat = seat;
      person.sent = person.seen = 0;
      person.replaced = false;
    });
    const large = players >= RULES.largeTableFrom;
    this.table = new Table(
      {
        players: [...this.people.map(({ name, house }) => (house ? { name, house } : { name })), ...bots.map((name) => ({ name }))],
        mode,
        housePowers: mode === 'full' || housePowers,
        ...(shortWorks === null ? {} : { shortWorks }),
        rules: PRESETS[large ? preset : '1.0'].rules,
      },
      difficulty,
      (seat) => this.isBot(seat),
    );
    this.begun = Date.now();
    this.tellRoom();
    for (const person of this.people) {
      person.line?.send({ type: 'game', step: 0, view: this.table.viewFor(person.seat!), history: [] });
    }
    this.carryOn();
  }

  /** Back to the lobby with the same people, once a game is over. */
  again(by: number): void {
    if (this.table?.phase !== 'finished' || !this.isHost(by, 'set up another game')) return;
    this.table = null;
    this.timing = null;
    for (const person of this.people) person.seat = null;
    for (const person of this.people.filter((p) => !p.line)) this.leave(person.id);
    this.tellRoom();
  }

  // ------------------------------------------------------------ The game

  act(id: number, action: SeatAction): void {
    const person = this.find(id);
    if (!person || !this.table) return;
    const reason = action.seat === person.seat ? this.table.act(action) : 'You can only act for yourself.';
    if (reason) this.notice(id, reason);
    else this.carryOn();
  }

  seen(id: number, step: number): void {
    const person = this.find(id);
    if (!person || !this.table) return;
    person.seen = Math.max(person.seen, Math.min(step, this.table.steps));
    this.checkClock();
  }

  private isBot(seat: Seat): boolean {
    const person = this.people.find((p) => p.seat === seat);
    return !person || person.replaced;
  }

  /** Lets the game run to the next decision, and sends everyone what they may see of it. */
  private carryOn(): void {
    const { table } = this;
    if (!table) return;
    const here = this.people.filter((p) => p.line && p.seat !== null);
    // With nobody here, the game waits. Otherwise the computer would play it out alone.
    if (here.length > 0) table.carryOn();
    table.takeSteps(here.map((p) => p.seat!)).forEach((steps, i) => {
      const last = steps[steps.length - 1];
      if (!last) return;
      here[i]!.sent = last.number;
      here[i]!.line?.send({ type: 'steps', steps });
    });
    if (table.phase === 'finished' && this.timing) this.setTiming(null);
    else this.checkClock();
    if (table.phase === 'finished') {
      this.writeDown(table);
      this.tellRoom();
    }
  }

  // ------------------------------------------------------------ The record of the game

  /** Once for each game, the moment it ends. */
  private writeDown(table: Table): void {
    if (this.finished && this.finished.record.id === table.id) return;
    const seats = this.people.flatMap(({ id, seat }): [number, Seat][] => (seat === null ? [] : [[id, seat]]));
    const record = table.record({
      id: table.id,
      ended: new Date(),
      place: 'online',
      // Someone who was away at the end, so that the computer finished the game for them, counts as the computer.
      bots: table.seats.filter((seat) => this.isBot(seat)),
      level: this.settings.difficulty,
      times: [],
      seconds: (Date.now() - this.begun) / 1000,
      lookedUp: [],
    });
    this.finished = { record, seats: new Map(seats), reports: new Map(), answers: new Map() };
    if (record.players.every((player) => player.bot)) return;
    this.keep(record, true);
  }

  /** Adds how long someone's screen spent on each part of the game that has just ended. */
  report(id: number, report: ScreenReport): void {
    if (!this.finished?.seats.has(id)) return;
    this.finished.reports.set(id, report);
    this.keepAgain(this.finished);
  }

  /** Adds what a player says about the game that has just ended. */
  answer(id: number, answers: Answers): void {
    if (!this.finished?.seats.has(id)) return;
    this.finished.answers.set(id, answers);
    this.keepAgain(this.finished);
  }

  private keepAgain({ record, seats, reports, answers }: Finished): void {
    let newer = withReports(record, [...reports.values()]);
    for (const [id, said] of answers) newer = withAnswers(newer, seats.get(id)!, said);
    this.keep(newer, false);
  }

  // ------------------------------------------------------------ Clocks

  /** What should be timed now, if anything. */
  private toTime(): Omit<Timing, 'step' | 'ends'> | null {
    const { table, settings } = this;
    if (!table || table.phase === 'finished') return null;
    if (table.phase === 'parley')
      return { kind: 'parley', seats: [], about: `parley ${table.flood}`, length: settings.parleySeconds * 1000 };
    if (settings.turnSeconds === 0) return null;
    const seats = table.waitingFor().filter((seat) => !this.isBot(seat));
    if (seats.length === 0) return null;
    // Everyone commits and discards at once, so there the time belongs to the step. Otherwise it belongs to the turn.
    const together = table.phase === 'commit' || table.phase === 'discard';
    const about = [table.phase, table.flood, ...(together ? [] : [table.turnCount, seats[0]])].join(' ');
    return { kind: 'turn', seats, about, length: settings.turnSeconds * 1000 };
  }

  /** Starts, changes or stops the shared clock to match the game. */
  private checkClock(): void {
    const wanted = this.toTime();
    if (!wanted) {
      if (this.timing) this.setTiming(null);
      return;
    }
    const now = this.timing;
    if (now?.about !== wanted.about) {
      this.setTiming({ ...wanted, step: this.table!.steps, ends: null });
      this.later('catch up', CATCH_UP, () => this.startClock());
    } else if (now.seats.join() !== wanted.seats.join()) {
      this.setTiming({ ...now, seats: wanted.seats });
    }
    const timing = this.timing!;
    if (timing.ends !== null) return;
    const timed = this.people.filter((p) => p.line && (timing.kind === 'parley' || timing.seats.includes(p.seat!)));
    // Someone who was not told of a step, because it was a rival's secret, has nothing more to see.
    if (timed.length > 0 && timed.every((p) => p.seen >= Math.min(timing.step, p.sent))) this.startClock();
  }

  private startClock(): void {
    if (!this.timing || this.timing.ends !== null) return;
    this.cancel('catch up');
    this.setTiming({ ...this.timing, ends: Date.now() + this.timing.length });
    this.later('time', this.timing.length, () => this.timeUp());
  }

  private setTiming(timing: Timing | null): void {
    this.timing = timing;
    if (!timing || timing.ends === null) this.cancel('time');
    if (!timing) this.cancel('catch up');
    const clock = this.clock();
    for (const person of this.people) person.line?.send({ type: 'clock', clock });
  }

  private clock(): RoomClock | null {
    const { timing } = this;
    if (!timing) return null;
    return { kind: timing.kind, seats: timing.seats, left: timing.ends === null ? null : Math.max(0, timing.ends - Date.now()) };
  }

  private timeUp(): void {
    const { timing, table } = this;
    if (!timing || !table) return;
    if (timing.kind === 'parley') table.endParley();
    else {
      for (const seat of timing.seats) {
        const person = this.people.find((p) => p.seat === seat);
        table.decideFor(seat);
        if (person) this.notice(person.id, 'Your time ran out, so the computer finished this for you.');
      }
    }
    this.carryOn();
  }

  // ------------------------------------------------------------ Talking

  chat(from: number, to: number | null, typed: string): void {
    const person = this.find(from);
    const text = tidyText(typed, CHAT_LENGTH);
    if (!person || !text) return;
    const other = to === null ? undefined : this.find(to);
    if (to !== null && (to === from || !other)) {
      this.notice(from, 'That player is not in the room.');
      return;
    }
    if (other && this.table?.phase !== 'parley') {
      this.notice(from, 'Private messages are for Parley. Now everyone reads what you write.');
      return;
    }
    const chat: ChatMessage = {
      id: this.nextId++,
      from: { id: from, name: person.name },
      to: other ? { id: other.id, name: other.name } : null,
      text,
    };
    this.chats = [...this.chats, chat].slice(-CHATS_KEPT);
    for (const p of this.people) if (!other || p === other || p === person) p.line?.send({ type: 'chats', chats: [chat] });
  }

  // ------------------------------------------------------------ Keeping everyone informed

  private info(): RoomInfo {
    return {
      code: this.code,
      stage: !this.table ? 'lobby' : this.table.phase === 'finished' ? 'finished' : 'playing',
      members: this.people.map(({ id, name, house, seat, line, replaced }) => ({ id, name, house, seat, here: line !== null, replaced })),
      host: this.host,
      settings: this.settings,
    };
  }

  private tellRoom(except?: Person): void {
    const room = this.info();
    for (const person of this.people) if (person !== except) person.line?.send({ type: 'room', room });
  }

  private notice(id: number, text: string): void {
    this.find(id)?.line?.send({ type: 'notice', text });
  }

  private isHost(id: number, what: string): boolean {
    if (id === this.host) return true;
    this.notice(id, `Only ${this.find(this.host)?.name ?? 'the host'} can ${what}.`);
    return false;
  }

  private find(id: number): Person | undefined {
    return this.people.find((p) => p.id === id);
  }

  // ------------------------------------------------------------ Timers

  private later(name: string, milliseconds: number, job: () => void): void {
    this.cancel(name);
    const timer = setTimeout(() => {
      this.timers.delete(name);
      try {
        job();
      } catch (error) {
        console.error(`Room ${this.code}:`, error);
      }
    }, milliseconds);
    timer.unref();
    this.timers.set(name, timer);
  }

  private cancel(name: string): void {
    clearTimeout(this.timers.get(name));
    this.timers.delete(name);
  }

  /** Stops every timer and sends everyone home. */
  close(reason?: string): void {
    for (const name of [...this.timers.keys()]) this.cancel(name);
    if (reason) for (const person of this.people) person.line?.send({ type: 'gone', reason, seatKept: false });
    this.people = [];
    this.table = null;
  }
}
