import { randomInt } from 'node:crypto';
import { CODE_LENGTH, CODE_LETTERS, ROOM_HOURS, readCode } from '@game/online';
import { type Keep, type Line, Room } from './room.ts';

/** More than one laptop will ever see, and few enough that it cannot be filled up with empty rooms. */
const MOST_ROOMS = 500;
const HOUR = 3_600_000;
const SWEEP = 10 * 60_000;

export type Entry = { room: Room; person: number } | { reason: string };

/** Every room on this server, by its code. */
export class Rooms {
  private readonly rooms = new Map<string, Room>();
  private readonly sweeper = setInterval(() => this.sweep(), SWEEP).unref();

  constructor(
    /** Writes down finished games. */
    private readonly keep: Keep = () => {},
  ) {}

  /** Opens a room with one person in it. */
  create(name: string, line: Line, share: string | null): Entry {
    if (this.rooms.size >= MOST_ROOMS) return { reason: 'There are too many rooms open on this server. Try again later.' };
    const code = this.newCode();
    const room = new Room(code, () => this.rooms.delete(code), this.keep);
    const entry = room.join(name, line, share);
    if ('reason' in entry) return entry;
    this.rooms.set(code, room);
    return { room, person: entry.person };
  }

  join(code: string, name: string, line: Line, share: string | null): Entry {
    const room = this.find(code);
    if (!room) return { reason: 'There is no room with that code. Check it with whoever sent it to you.' };
    const entry = room.join(name, line, share);
    return 'reason' in entry ? entry : { room, person: entry.person };
  }

  rejoin(code: string, key: string, line: Line, share: string | null): Entry {
    const room = this.find(code);
    if (!room) return { reason: 'This room has closed.' };
    const entry = room.rejoin(key, line, share);
    return 'reason' in entry ? entry : { room, person: entry.person };
  }

  get size(): number {
    return this.rooms.size;
  }

  /** Closes rooms nobody has used for a day. */
  sweep(): void {
    for (const [code, room] of this.rooms) {
      if (Date.now() - room.lastUsed < ROOM_HOURS * HOUR) continue;
      room.close(`This room was closed, because nobody had used it for ${ROOM_HOURS} hours.`);
      this.rooms.delete(code);
    }
  }

  close(): void {
    clearInterval(this.sweeper);
    for (const room of this.rooms.values()) room.close('The server has stopped.');
    this.rooms.clear();
  }

  private find(typed: string): Room | undefined {
    const code = readCode(typed);
    return code ? this.rooms.get(code) : undefined;
  }

  private newCode(): string {
    let code: string;
    do code = Array.from({ length: CODE_LENGTH }, () => CODE_LETTERS[randomInt(CODE_LETTERS.length)]).join('');
    while (this.rooms.has(code));
    return code;
  }
}
