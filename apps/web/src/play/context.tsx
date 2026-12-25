import { RULES, type Rules, type WorksActionId } from '@game/data';
import type { Seat, Telling } from '@game/engine';
import { createContext, type ReactNode, useContext } from 'react';
import type { GameSession, Shown } from '../game/session.ts';
import type { Choice } from './choice.ts';

/** What a kind of game adds around the board. Everything is optional. */
export interface Extras {
  /** Under the headline: a clock, or who has dropped out. */
  status?: ReactNode;
  /** Above the deals in Parley. */
  parley?: ReactNode;
  /** Below the choices in every other step. */
  talk?: ReactNode;
  /** At the top of the menu. */
  menu?: ReactNode;
  /** Instead of "Play again" under the final scores. */
  ending?: ReactNode;
  /** Under the final scores: what players thought, and what has been kept about the game. */
  afterwards?: ReactNode;
  /** What leaving the game means. */
  leaving?: string;
  /** Seats whose player has lost the connection. */
  away?: Seat[];
  /** Lessons: the only Works actions on show. */
  actions?: readonly WorksActionId[];
  /** Lessons: leave out what has not been explained yet. */
  simple?: boolean;
}

/** What every part of the game screen needs. */
export interface Play {
  session: GameSession;
  shown: Shown;
  choice: Choice;
  telling: Telling;
  /** The seat this screen belongs to, or null when several people share it. */
  you: Seat | null;
  /** Opens the full reckoning for a tier of this flood. */
  explain: (tier: number) => void;
  /** On a phone, the dock that `Foot` fills; null until it is on the page. Undefined on wider screens. */
  dock?: HTMLElement | null;
  /** Pass-and-play: shows a player their own cards, behind a cover. */
  look?: (seat: Seat) => void;
  extras: Extras;
}

const Context = createContext<Play | null>(null);
export const PlayProvider = Context.Provider;

export function usePlay(): Play {
  const play = useContext(Context);
  if (!play) throw new Error('This belongs inside a game.');
  return play;
}

/** The rules of the game on screen. Outside a game, the rules as printed. */
export const useGameRules = (): Rules => useContext(Context)?.shown.view.rules ?? RULES;

/** True where there is no room beside the board, so what matters most moves into the dock. */
export const useCompact = () => usePlay().dock !== undefined;

/** "You" or the player's name. */
export function useNaming(): {
  who: (seat: Seat) => string;
  whose: (seat: Seat) => string;
  does: (seat: Seat, you: string, they: string) => string;
} {
  const { telling, you } = usePlay();
  const who = (seat: Seat) => (seat === you ? 'You' : (telling.names[seat] ?? ''));
  return {
    who,
    whose: (seat) => (seat === you ? 'your' : `${telling.names[seat]}'s`),
    does: (seat, mine, theirs) => `${who(seat)} ${seat === you ? mine : theirs}`,
  };
}
