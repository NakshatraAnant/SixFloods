import { RULES, type Rules } from '@game/data';
import { useSyncExternalStore } from 'react';

/** The rule someone asked to read, over whatever is on screen. */
interface Opened {
  id: string;
  /** The rules of the game being played, which may be an experiment. */
  rules: Rules;
}

let opened: Opened | null = null;
const listeners = new Set<() => void>();

function set(next: Opened | null): void {
  opened = next;
  for (const listener of listeners) listener();
}

export const openRule = (id: string, rules: Rules = RULES) => set({ id, rules });
export const closeRule = () => set(null);

export function useOpenedRule(): Opened | null {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    () => opened,
  );
}
