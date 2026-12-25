import type { HouseId } from '@game/data';
import type { Seat } from '@game/engine';
import {
  type ChatMessage,
  type ClientMessage,
  NAME_LENGTH,
  type RoomClock,
  type RoomInfo,
  type RoomSettings,
  readCode,
  type ServerMessage,
  tidyText,
} from '@game/online';
import type { Answers } from '@game/records';
import { useSyncExternalStore } from 'react';
import { Connection, type LinkState } from './connection.ts';
import { OnlineGame } from './onlineGame.ts';
import { forgetKey, saveKey } from './seats.ts';

/** The shared clock, in this device's own time. */
export interface ShownClock extends Omit<RoomClock, 'left'> {
  /** When it runs out, or null while it waits for everyone to catch up. */
  ends: number | null;
}

export interface RoomShown {
  link: LinkState;
  room: RoomInfo | null;
  /** This player's number in the room. */
  you: number;
  /** The address friends in the same house can use, when this page was opened as "localhost". */
  share: string | null;
  chats: ChatMessage[];
  clock: ShownClock | null;
  game: OnlineGame | null;
  notice: { id: number; text: string } | null;
  /** Why this player is no longer in the room. */
  gone: { reason: string; seatKept: boolean } | null;
}

/** How this browser means to come in: with a new room, into a friend's room, or back to its own seat. */
export type Entrance = Extract<ClientMessage, { type: 'create' | 'join' | 'rejoin' }>;

/** Choices made in the lobby. */
interface Chosen {
  settings?: RoomSettings;
  house?: HouseId | null;
}

/** If the server has not agreed by then, its own word counts again. */
const SETTLES = 2000;

let clients = 0;

/** One room as this browser knows it. Pages draw what `getShown` returns, and call the methods. */
export class RoomClient {
  /** Tells one visit from the next, so that the page starts afresh. */
  readonly id = ++clients;
  private shown: RoomShown = {
    link: 'connecting',
    room: null,
    you: 0,
    share: null,
    chats: [],
    clock: null,
    game: null,
    notice: null,
    gone: null,
  };
  private readonly listeners = new Set<() => void>();
  private readonly connection: Connection;
  private notices = 0;
  /** This player's answers about the last game have been sent. */
  answered = false;
  /** This player has asked for another game, so the final scores may make way for the lobby. */
  private moveOn = false;
  /** The room as the server last described it. */
  private told: RoomInfo | null = null;
  /** What this player has just chosen. Shown at once, without waiting for the server to agree. */
  private chosen: Chosen = {};
  private settling: ReturnType<typeof setTimeout> | undefined;

  constructor(private entrance: Entrance) {
    this.connection = new Connection({
      onOpen: () => this.connection.send(this.entrance),
      onMessage: (message) => this.receive(message),
      onState: (link) => this.change({ link }),
    });
  }

  /** The room this leads to, if it is known yet. */
  get code(): string | null {
    return this.shown.room?.code ?? ('code' in this.entrance ? readCode(this.entrance.code) : null);
  }

  getShown = (): RoomShown => this.shown;

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  open(): void {
    this.connection.open();
  }

  /** Leaves the page. The seat is kept. */
  close(): void {
    clearTimeout(this.settling);
    this.connection.close();
  }

  /** Gives up the seat for good. */
  leave(): void {
    this.connection.send({ type: 'leave' });
    if (this.shown.room) forgetKey(this.shown.room.code);
    this.close();
  }

  send = (message: ClientMessage): boolean => {
    const sent = this.connection.send(message);
    if (!sent) this.say('You are not connected. Trying to reach the server again.');
    return sent;
  };

  dismiss = (): void => this.change({ notice: null });

  /** Sends what this player thought of the game that has just ended. */
  answer = (answers: Answers): boolean => {
    if (!this.send({ type: 'answers', answers })) return false;
    this.answered = true;
    this.change({});
    return true;
  };

  choose = (chosen: Chosen): void => {
    this.chosen = { ...this.chosen, ...chosen };
    if (chosen.settings) this.send({ type: 'settings', settings: chosen.settings });
    if (chosen.house !== undefined) this.send({ type: 'house', house: chosen.house });
    clearTimeout(this.settling);
    this.settling = setTimeout(this.settle, SETTLES);
    this.showRoom();
  };

  private settle = (): void => {
    this.chosen = {};
    this.showRoom();
  };

  /** The host asks for another game with the same people. */
  again = (): void => {
    this.moveOn = this.send({ type: 'again' });
  };

  /** Puts the finished game away and shows the lobby. */
  backToLobby = (): void => {
    this.moveOn = false;
    this.shown.game?.close();
    this.change({ game: null, clock: null });
  };

  private say(text: string): void {
    this.change({ notice: { id: ++this.notices, text } });
  }

  private change(patch: Partial<RoomShown>): void {
    this.shown = { ...this.shown, ...patch };
    for (const listener of this.listeners) listener();
  }

  private receive(message: ServerMessage): void {
    switch (message.type) {
      case 'joined':
        // From now on, coming back means coming back to this seat.
        this.entrance = { type: 'rejoin', code: message.room.code, key: message.key };
        saveKey(message.room.code, message.key);
        this.change({ you: message.you, share: message.share, chats: [], notice: null });
        this.takeRoom(message.room);
        break;
      case 'room':
        this.takeRoom(message.room);
        break;
      case 'game':
        this.takeGame(message);
        break;
      case 'steps':
        this.shown.game?.receive(message.steps);
        break;
      case 'clock':
        this.takeClock(message.clock);
        break;
      case 'chats':
        this.change({ chats: [...this.shown.chats, ...message.chats] });
        break;
      case 'notice':
        // Before anyone is in, a refusal is an answer: there is nothing to stay for.
        if (!this.shown.room) this.end({ reason: message.text, seatKept: false });
        else {
          this.shown.game?.refused();
          this.settle();
          this.say(message.text);
        }
        break;
      case 'gone':
        if (this.entrance.type === 'rejoin' && !message.seatKept) forgetKey(this.entrance.code);
        this.end({ reason: message.reason, seatKept: message.seatKept });
        break;
    }
  }

  private takeClock(clock: RoomClock | null): void {
    this.change({
      clock: clock && { kind: clock.kind, seats: clock.seats, ends: clock.left === null ? null : Date.now() + clock.left },
    });
  }

  private end(gone: NonNullable<RoomShown['gone']>): void {
    this.shown.game?.close();
    this.close();
    this.change({ gone, game: null });
  }

  private takeRoom(room: RoomInfo): void {
    this.told = room;
    if (JSON.stringify(room.settings) === JSON.stringify(this.chosen.settings)) delete this.chosen.settings;
    if (room.members.find((member) => member.id === this.shown.you)?.house === this.chosen.house) delete this.chosen.house;
    this.showRoom();
    if (room.stage === 'lobby' && this.moveOn) this.backToLobby();
    const { game } = this.shown;
    if (game && room.stage !== 'lobby') game.setBots(botSeats(room, game.getShown().view.players.length));
  }

  private showRoom(): void {
    const { told, chosen } = this;
    if (!told) return;
    const { settings = told.settings, house } = chosen;
    const members =
      house === undefined ? told.members : told.members.map((member) => (member.id === this.shown.you ? { ...member, house } : member));
    this.change({ room: { ...told, settings, members } });
  }

  private takeGame(message: Extract<ServerMessage, { type: 'game' }>): void {
    const { room, you } = this.shown;
    const seat = room?.members.find((member) => member.id === you)?.seat;
    if (!room || seat === null || seat === undefined) return;
    this.shown.game?.close();
    if (message.step === 0) this.answered = false;
    const game = new OnlineGame(
      message,
      seat,
      botSeats(room, message.view.players.length),
      (action) => this.connection.send({ type: 'act', action }),
      (step) => this.connection.send({ type: 'seen', step }),
      (report) => this.connection.send({ type: 'report', report }),
    );
    this.change({ game });
  }
}

/** Seats played by the computer: nobody joined, or whoever did has been away too long. */
function botSeats(room: RoomInfo, players: number): Seat[] {
  const people = new Set(room.members.filter((member) => !member.replaced).map((member) => member.seat));
  return Array.from({ length: players }, (_, seat) => seat).filter((seat) => !people.has(seat));
}

export function useRoom(client: RoomClient): RoomShown {
  return useSyncExternalStore(client.subscribe, client.getShown);
}

/** A name as the server will read it. */
export const tidyName = (name: string) => tidyText(name, NAME_LENGTH);
