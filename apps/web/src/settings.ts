import { useSyncExternalStore } from 'react';
import { readSaved, save } from './store.ts';

/** How long each moment stays on screen, as a multiple of the usual time. */
export const SPEEDS = {
  relaxed: { name: 'Relaxed', pace: 1.7 },
  normal: { name: 'Normal', pace: 1 },
  quick: { name: 'Quick', pace: 0.4 },
  instant: { name: 'Instant', pace: 0 },
} as const;
export type Speed = keyof typeof SPEEDS;

export interface Settings {
  speed: Speed;
  sound: boolean;
  /** Finished games on this device are sent to the people making the game, without names. */
  sendGames: boolean;
}

const KEY = 'settings';
const saved = readSaved<Partial<Settings>>(KEY);
let settings: Settings = {
  speed: saved?.speed && saved.speed in SPEEDS ? saved.speed : 'normal',
  sound: saved?.sound === true,
  sendGames: saved?.sendGames !== false,
};
const listeners = new Set<() => void>();

export function getSettings(): Settings {
  return settings;
}

export function changeSettings(change: Partial<Settings>): void {
  settings = { ...settings, ...change };
  save(KEY, settings);
  for (const listener of listeners) listener();
}

export function subscribeSettings(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useSettings(): Settings {
  return useSyncExternalStore(subscribeSettings, getSettings);
}

export function pace(): number {
  return SPEEDS[settings.speed].pace;
}
