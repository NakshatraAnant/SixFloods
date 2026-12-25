import { dayOf, emptyPlayer, emptyPlaytest, leaders, type PlayerRecord, type Playtest } from '@game/records';
import { useSyncExternalStore } from 'react';
import { newId } from '../ids.ts';
import { readSaved, save } from '../store.ts';
import type { Timed } from './timer.ts';

export type FormPart = 'before' | 'during' | 'after';

/** A playtest that is still being written. It is kept in this browser after every change. */
export interface Draft extends Timed {
  part: FormPart;
  /** When it was last changed. */
  changed: number;
}

const KEY = 'drafts';
let drafts: Record<string, Draft> = readSaved<Record<string, Draft>>(KEY) ?? {};
const listeners = new Set<() => void>();

/** False if the browser would not keep them, as in some private windows. */
let kept = true;
export const draftsAreKept = () => kept;

function set(next: Record<string, Draft>): void {
  drafts = next;
  kept = save(KEY, drafts);
  for (const listener of listeners) listener();
}

export function keepDraft(draft: Draft): void {
  set({ ...drafts, [draft.playtest.id]: { ...draft, changed: Date.now() } });
}

export function dropDraft(id: string): void {
  const { [id]: _, ...rest } = drafts;
  set(rest);
}

/** A seat on the form. Its tick for having played before starts empty, which means no. */
export const newSeat = (): PlayerRecord => ({ ...emptyPlayer(), playedBefore: false });

/** Starts a new record, dated today. The place and the host are usually the same as last time. */
export function beginDraft(last?: Playtest): string {
  const { city = '', venue = '', host = '' } = last ?? {};
  const blank = emptyPlaytest(newId(), dayOf(new Date()));
  const playtest = { ...blank, city, venue, host, players: blank.players.map(newSeat) };
  keepDraft({ playtest, clock: null, part: 'before', changed: 0 });
  return playtest.id;
}

/** Opens a record that has been saved before. */
export const draftOf = (playtest: Playtest): Draft => ({ playtest, clock: null, part: 'after', changed: 0 });

/** The most points win. Only a tie, or points nobody wrote down, leaves the winner to be ticked. */
export function withWinner(playtest: Playtest): Playtest {
  const best = leaders(playtest.players);
  if (best.length === 0) return playtest;
  return { ...playtest, winners: best.length === 1 ? best : playtest.winners.filter((seat) => best.includes(seat)) };
}

export function useDrafts(): Record<string, Draft> {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    () => drafts,
  );
}
