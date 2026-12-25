import type { Difficulty } from '@game/bots';
import type { HouseId, PresetId } from '@game/data';
import type { GameEvent, GameMode, PlayerView, Seat, SeatAction } from '@game/engine';
import type { Answers, ScreenReport } from '@game/records';

/** What the host chooses in the lobby. */
export interface RoomSettings {
  players: number;
  /** Computer players take the seats nobody has joined. */
  fill: boolean;
  mode: GameMode;
  /** The full game always has them. */
  housePowers: boolean;
  /** Null follows the usual rule for the number of players. */
  shortWorks: boolean | null;
  difficulty: Difficulty;
  preset: PresetId;
  parleySeconds: number;
  /** Seconds for each decision, or 0 for no limit. */
  turnSeconds: number;
}

/** Someone who has joined the room. */
export interface Member {
  id: number;
  name: string;
  /** The House asked for in the lobby, or null for any. */
  house: HouseId | null;
  /** Where they sit, once the game has begun. */
  seat: Seat | null;
  here: boolean;
  /** They have been away too long, so the computer is playing for them. */
  replaced: boolean;
}

export interface RoomInfo {
  code: string;
  stage: 'lobby' | 'playing' | 'finished';
  members: Member[];
  /** The member who may change settings, begin the game and remove players. */
  host: number;
  settings: RoomSettings;
}

export interface ChatMessage {
  id: number;
  from: { id: number; name: string };
  /** Null when the whole table can read it. */
  to: { id: number; name: string } | null;
  text: string;
}

/** Something that happened in the game, as one seat may see it, with the table as it stands afterwards. */
export interface Step {
  number: number;
  events: GameEvent[];
  view: PlayerView;
  /** The seat the computer played, or null when a person acted or the game moved on by itself. */
  bot: Seat | null;
}

/** A clock everyone shares. */
export interface RoomClock {
  kind: 'parley' | 'turn';
  /** The seats being timed. Empty for Parley, which times everyone. */
  seats: Seat[];
  /** Milliseconds left when the message was sent, or null while the clock waits for everyone to catch up. */
  left: number | null;
}

/** What a browser may send. Every message is checked on arrival. */
export type ClientMessage =
  | { type: 'create'; name: string }
  | { type: 'join'; code: string; name: string }
  | { type: 'rejoin'; code: string; key: string }
  | { type: 'settings'; settings: RoomSettings }
  | { type: 'house'; house: HouseId | null }
  | { type: 'start' }
  | { type: 'again' }
  | { type: 'remove'; member: number }
  | { type: 'leave' }
  | { type: 'act'; action: SeatAction }
  /** This browser has shown everything up to this step, so a shared clock may start. */
  | { type: 'seen'; step: number }
  | { type: 'chat'; to: number | null; text: string }
  /** What this screen measured, sent once it has shown the final scores. */
  | { type: 'report'; report: ScreenReport }
  /** What this player says about the game afterwards. */
  | { type: 'answers'; answers: Answers };

/** What the server sends. No message ever holds another player's secrets. */
export type ServerMessage =
  /** You are in. The key proves who you are when you come back, so it stays in this browser. */
  | { type: 'joined'; you: number; key: string; room: RoomInfo; share: string | null }
  | { type: 'room'; room: RoomInfo }
  /** The whole game so far, for someone who has just arrived or come back. */
  | { type: 'game'; step: number; view: PlayerView; history: { flood: number; events: GameEvent[] }[] }
  | { type: 'steps'; steps: Step[] }
  | { type: 'clock'; clock: RoomClock | null }
  | { type: 'chats'; chats: ChatMessage[] }
  /** Something for this player alone: why a move was refused, or what the clock did. */
  | { type: 'notice'; text: string }
  /** This connection is over, so do not come back by itself. `seatKept` says whether the key still works. */
  | { type: 'gone'; reason: string; seatKept: boolean };
