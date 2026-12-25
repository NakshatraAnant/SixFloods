import type { TimedPhase } from '@game/data';
import type { Phase } from '@game/engine';
import { type FloodTimes, noTimes, type ScreenReport } from '@game/records';

/** The part of a flood that each step belongs to. Setting up, the omen and the final scoring belong to none. */
export const PART_OF: Partial<Record<Phase, TimedPhase>> = {
  works: 'works',
  slide: 'works',
  freeLevee: 'works',
  parley: 'parley',
  commit: 'commit',
  river: 'river',
  turnCard: 'river',
  beside: 'harvest',
  under: 'harvest',
  silt: 'harvest',
  discard: 'harvest',
};

/** A page that was out of sight for longer than this was left alone, not played. */
const LEFT_ALONE = 5 * 60_000;

/** What has been measured so far, in milliseconds. */
export interface WatchNotes {
  times: (FloodTimes | null)[];
  total: number;
  lookedUp: string[];
}

/** Measures how long the table spends on each part of each flood, for the record of the game. */
export class Stopwatch {
  readonly notes: WatchNotes;
  private since: number | null = null;
  private flood = 0;
  private part: TimedPhase | null = null;

  constructor(
    notes?: WatchNotes,
    /** Someone who came back in the middle of this flood has not seen all of it, nor the ones before. */
    private readonly missed = 0,
  ) {
    this.notes = notes ?? { times: [], total: 0, lookedUp: [] };
  }

  start(): void {
    this.since = Date.now();
    globalThis.document?.addEventListener('visibilitychange', this.seen);
  }

  stop(): void {
    this.count();
    this.since = null;
    globalThis.document?.removeEventListener('visibilitychange', this.seen);
  }

  /** From now on the screen shows this. */
  at(flood: number, part: TimedPhase | null): void {
    this.count();
    this.flood = flood;
    this.part = part;
  }

  private count(): void {
    if (this.since === null) return;
    const now = Date.now();
    const spent = now - this.since;
    this.since = now;
    this.notes.total += spent;
    if (this.part === null || this.flood <= this.missed) return;
    const { times } = this.notes;
    while (times.length < this.flood) times.push(null);
    const flood = times[this.flood - 1] ?? noTimes();
    times[this.flood - 1] = { ...flood, [this.part]: (flood[this.part] ?? 0) + spent };
  }

  private seen = (): void => {
    if (document.hidden) this.count();
    else if (this.since !== null && Date.now() - this.since > LEFT_ALONE) this.since = Date.now();
  };

  lookedUp(rule: string): void {
    this.notes.lookedUp.push(rule);
  }

  /** What was measured, in whole seconds. The total is null on a screen that did not see the whole game. */
  report(): ScreenReport {
    this.count();
    const { times, total, lookedUp } = this.notes;
    const seconds = (value: number | null) => (value === null ? null : Math.round(value / 1000));
    return {
      times: times.map((flood) => {
        const { works, parley, commit, river, harvest } = flood ?? noTimes();
        return {
          works: seconds(works),
          parley: seconds(parley),
          commit: seconds(commit),
          river: seconds(river),
          harvest: seconds(harvest),
        };
      }),
      seconds: this.missed > 0 ? null : seconds(total),
      lookedUp: [...lookedUp],
    };
  }
}
