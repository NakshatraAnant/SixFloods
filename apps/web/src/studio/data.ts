import type { GateNotes, Playtest, StudioData } from '@game/records';
import { useSyncExternalStore } from 'react';
import { onTaken, sendAll } from '../outbox.ts';
import { ask, NO_ANSWER } from '../server.ts';

/** What the studio knows, and whether the server lets this browser in. */
export interface StudioShown {
  door: 'checking' | 'shut' | 'open' | 'unreachable';
  data: StudioData | null;
}

let shown: StudioShown = { door: 'checking', data: null };
const listeners = new Set<() => void>();

function set(change: Partial<StudioShown>): void {
  shown = { ...shown, ...change };
  for (const listener of listeners) listener();
}
const setData = (change: Partial<StudioData>) => shown.data && set({ data: { ...shown.data, ...change } });

export async function loadStudio(): Promise<void> {
  const door = await ask<{ open: boolean }>('/api/studio/door');
  if (door?.ok && !door.body.open) return set({ door: 'shut', data: null });
  const answer = door && (await ask<StudioData>('/api/studio/all'));
  if (answer?.ok) set({ door: 'open', data: answer.body });
  else set({ door: 'unreachable' });
}

/** Asks the server to do something, and says what went wrong, if anything did. */
async function tell<T>(path: string, body: unknown): Promise<{ done: T } | { problem: string }> {
  const answer = await ask<T & { error?: string }>(path, body);
  if (answer?.ok) return { done: answer.body };
  if (answer?.status === 401 && shown.door === 'open') set({ door: 'shut', data: null });
  return { problem: answer?.body.error ?? NO_ANSWER };
}

export async function enterStudio(key: string): Promise<string | null> {
  const answer = await tell('/api/studio/enter', { key });
  if ('problem' in answer) return answer.problem;
  await loadStudio();
  void sendAll();
  return null;
}

export async function leaveStudio(): Promise<void> {
  await tell('/api/studio/leave', {});
  set({ door: 'shut', data: null });
}

export async function removeKept(shelf: 'hosts' | 'playtests', id: string): Promise<string | null> {
  const answer = await tell('/api/studio/delete', { shelf, id });
  if ('problem' in answer) return answer.problem;
  const { data } = shown;
  if (data && shelf === 'hosts') setData({ hosts: data.hosts.filter((host) => host.id !== id) });
  if (data && shelf === 'playtests') setData({ playtests: data.playtests.filter((playtest) => playtest.id !== id) });
  return null;
}

export async function saveNotes(notes: GateNotes): Promise<string | null> {
  const answer = await tell<GateNotes>('/api/studio/notes', notes);
  if ('problem' in answer) return answer.problem;
  setData({ notes: answer.done });
  return null;
}

/** A playtest from this browser has reached the server. */
function taken(playtest: Playtest): void {
  if (!shown.data) {
    void loadStudio();
    return;
  }
  const { playtests } = shown.data;
  const known = playtests.some((each) => each.id === playtest.id);
  setData({ playtests: known ? playtests.map((each) => (each.id === playtest.id ? playtest : each)) : [playtest, ...playtests] });
}

/** Begins when a page of the studio is on screen, and ends when it is left. */
export function openStudio(): () => void {
  void loadStudio();
  const stopTaking = onTaken(taken);
  const back = () => {
    if (shown.door === 'unreachable' && !document.hidden) void loadStudio();
  };
  const again = setInterval(back, 20_000);
  window.addEventListener('online', back);
  document.addEventListener('visibilitychange', back);
  return () => {
    stopTaking();
    clearInterval(again);
    window.removeEventListener('online', back);
    document.removeEventListener('visibilitychange', back);
  };
}

export function useStudio(): StudioShown {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    () => shown,
  );
}
