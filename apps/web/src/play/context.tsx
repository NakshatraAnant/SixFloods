import type { Seat, Telling } from '@game/engine';
import { createContext, useContext } from 'react';
import type { GameSession, Shown } from '../game/session.ts';
import type { Choice } from './choice.ts';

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
}

const Context = createContext<Play | null>(null);
export const PlayProvider = Context.Provider;

export function usePlay(): Play {
  const play = useContext(Context);
  if (!play) throw new Error('This belongs inside a game.');
  return play;
}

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
