import type { Playtest } from '@game/records';
import { useSyncExternalStore } from 'react';
import { ask } from './server.ts';
import { readSaved, save } from './store.ts';

/** A record on its way to the server. */
export interface Waiting {
  /** Games from this browser need no key. Playtests logged in the studio do. */
  to: 'games' | 'studio';
  playtest: Playtest;
  /** Why the server will not take it as it is, in its own words. */
  refused: string | null;
}

export interface Outbox {
  waiting: readonly Waiting[];
  /** What stopped the last try: no server, or a studio that wants its key. */
  held: 'unreachable' | 'locked' | null;
}

const PATHS = { games: '/api/games', studio: '/api/studio/playtests' };
const KEY = 'outbox';
/** How often to try again while something is waiting. */
const AGAIN = 20_000;

let outbox: Outbox = { waiting: readSaved<Waiting[]>(KEY) ?? [], held: null };
let sending = false;
let timer: ReturnType<typeof setTimeout> | undefined;
const listeners = new Set<() => void>();
const takers = new Set<(playtest: Playtest) => void>();

function set(change: Partial<Outbox>): void {
  outbox = { ...outbox, ...change };
  if (change.waiting) save(KEY, change.waiting);
  for (const listener of listeners) listener();
}

/** Puts a record in the way out, in place of an older edition of it, and tries to send everything. */
export function post(to: Waiting['to'], playtest: Playtest): void {
  set({ waiting: [...outbox.waiting.filter((each) => each.playtest.id !== playtest.id), { to, playtest, refused: null }] });
  void sendAll();
}

export function takeBack(id: string): void {
  set({ waiting: outbox.waiting.filter((each) => each.playtest.id !== id) });
}

/** Sends what is waiting, one record after another. Whatever cannot be sent stays safe in this browser. */
export async function sendAll(): Promise<void> {
  if (sending) return;
  sending = true;
  clearTimeout(timer);
  const tried = new Set<Waiting>();
  let held: Outbox['held'] = null;
  for (;;) {
    const next = outbox.waiting.find((each) => !each.refused && !tried.has(each));
    if (!next) break;
    tried.add(next);
    const answer = await ask<Playtest & { error?: string }>(PATHS[next.to], next.playtest);
    if (!answer) {
      held = 'unreachable';
      break;
    }
    // While it was on its way, a newer edition may have taken its place. That one still has to go.
    const mine = outbox.waiting.includes(next);
    if (answer.ok) {
      if (mine) takeBack(next.playtest.id);
      if (next.to === 'studio') for (const taker of takers) taker(answer.body);
    } else if (answer.status === 401) held = 'locked';
    else if (answer.status === 429 || answer.status >= 500) held = 'unreachable';
    else if (mine) {
      const refused = answer.body.error ?? 'The server refused it.';
      // A record nobody can mend is let go. One from the studio is kept, so that it can be put right.
      if (next.to === 'games') takeBack(next.playtest.id);
      else set({ waiting: outbox.waiting.map((each) => (each === next ? { ...each, refused } : each)) });
    }
  }
  sending = false;
  if (outbox.held !== held) set({ held });
  if (outbox.waiting.some((each) => !each.refused)) timer = setTimeout(() => void sendAll(), AGAIN);
}

/** Called with each playtest the studio's server has taken. */
export function onTaken(taker: (playtest: Playtest) => void): () => void {
  takers.add(taker);
  return () => {
    takers.delete(taker);
  };
}

export const peek = (): Outbox => outbox;

export function useOutbox(): Outbox {
  return useSyncExternalStore((listener) => {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  }, peek);
}

/** Tries whatever is left from last time, and again whenever the connection comes back. */
export function openOutbox(): void {
  window.addEventListener('online', () => void sendAll());
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) void sendAll();
  });
  void sendAll();
}
