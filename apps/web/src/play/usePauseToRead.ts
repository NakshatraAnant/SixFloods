import { useEffect } from 'react';
import type { GameSession } from '../game/session.ts';
import { useOpenedRule } from '../rules/opened.ts';

/** While someone reads a rule, the show waits for them. */
export function usePauseToRead(session: GameSession): void {
  const reading = useOpenedRule() !== null;
  useEffect(() => {
    if (!reading || session.getShown().paused) return;
    session.pause();
    return () => session.resume();
  }, [reading, session]);
}
