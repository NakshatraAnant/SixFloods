import type { GameEvent } from '@game/engine';

/** How the show of one tier unfolds. */
export const TIER_BEATS = { faceDown: 0, turned: 1, counted: 2, settled: 3 } as const;

/** How long each beat of a moment stays on screen, in milliseconds at normal speed. */
export function beatsFor(events: GameEvent[], byPerson: boolean): number[] {
  const has = (type: GameEvent['type']) => events.some((event) => event.type === type);
  if (has('tierResolved')) return [350, 550, 550, has('pledgeJudged') ? 1900 : 900];
  if (has('floodBegan')) return [2400];
  if (has('gameOver')) return [0];
  if (has('silted')) return [1100];
  if (has('stilthouseScored') || has('steadingLost') || has('leveeTook')) return [2000];
  if (events.some((event) => event.type === 'grain' && event.source === 'beside')) return [1700];
  if (has('allLocked')) return [700];
  if (has('locked')) return [60];
  if (has('cardTurned')) return [1200];
  if (has('discarded')) return [350];
  if (byPerson) return [250];
  if (has('offered') || has('offerClosed') || has('pledged') || has('gave')) return [700];
  if (events.length === 0) return [250];
  return [650];
}

/** Bots take 0.4 to 1.2 seconds over a turn. When everyone acts at once they are quicker, since nobody waits for them. */
export function thinkingTime(alone: boolean): number {
  return alone ? 400 + Math.random() * 800 : 120 + Math.random() * 280;
}
