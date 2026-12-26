import { RULES } from '@game/data';
import { emptyPlaytest, noTimes, type Playtest } from '@game/records';
import { describe, expect, it } from 'vitest';
import { withWinner } from '../../apps/web/src/studio/drafts.ts';
import {
  beginClock,
  clockFace,
  endClock,
  goBack,
  goOn,
  pauseClock,
  reading,
  resumeClock,
  type Timed,
  tableSteps,
} from '../../apps/web/src/studio/timer.ts';

const MINUTE = 60_000;
const blank = (changes: Partial<Playtest> = {}): Timed => ({
  playtest: { ...emptyPlaytest('a', '2026-12-25', 4), ...changes },
  clock: null,
});

describe('The clock on the table', () => {
  it('goes through every part of every flood', () => {
    const steps = tableSteps('first-flood');
    expect(steps).toHaveLength(1 + RULES.firstFloodFloods * 5 + 1);
    expect(steps.map((step) => step.name).slice(0, 7)).toEqual([
      'Placing the first steadings',
      'Flood 1, Works',
      'Flood 1, Parley',
      'Flood 1, Commit',
      'Flood 1, River',
      'Flood 1, Harvest',
      'Flood 2, Works',
    ]);
    expect(tableSteps('full')).toHaveLength(1 + RULES.floods * 5 + 1);
  });

  it('writes down each part, and the whole game when it is over', () => {
    let timed = beginClock(blank(), 0);
    let now = 0;
    const steps = tableSteps('first-flood');
    for (let i = 0; i < steps.length; i++) {
      now += (i + 1) * 10_000;
      timed = goOn(timed, now);
    }
    expect(timed.clock).toBeNull();
    const { times, minutes } = timed.playtest;
    expect(times).toHaveLength(RULES.firstFloodFloods);
    expect(times[0]).toEqual({ works: 20, parley: 30, commit: 40, river: 50, harvest: 60 });
    expect(times[3]).toEqual({ works: 170, parley: 180, commit: 190, river: 200, harvest: 210 });
    expect(minutes).toBe(Math.round(now / MINUTE));
  });

  it('does not count a pause', () => {
    let timed = goOn(beginClock(blank(), 0), MINUTE);
    timed = pauseClock(timed, 3 * MINUTE);
    expect(reading(timed.clock!, 90 * MINUTE)).toEqual({ here: 2 * MINUTE, total: 3 * MINUTE });
    timed = resumeClock(timed, 90 * MINUTE);
    timed = endClock(timed, 91 * MINUTE);
    expect(timed.playtest.times[0]!.works).toBe(180);
    expect(timed.playtest.minutes).toBe(4);
  });

  it('can go back a step and carry on from where that one stopped', () => {
    let timed = goOn(beginClock(blank(), 0), 0);
    timed = goOn(timed, 40_000);
    timed = goBack(timed, 45_000);
    expect(reading(timed.clock!, 45_000).here).toBe(40_000);
    timed = goOn(timed, 65_000);
    expect(timed.playtest.times[0]).toMatchObject({ works: 60, parley: 5 });
    expect(reading(timed.clock!, 65_000).here).toBe(5000);
    expect(goBack(beginClock(blank(), 0), 10).clock!.step).toBe(0);
  });

  it('keeps times that were typed in for other floods', () => {
    const typed = { ...noTimes(), works: 300 };
    let timed = goOn(beginClock(blank({ times: [noTimes(), typed] }), 0), 0);
    timed = goOn(timed, 10_000);
    expect(timed.playtest.times).toEqual([{ ...noTimes(), works: 10 }, typed]);
  });

  it('is easy to read', () => {
    expect([0, 65_000, 599_999, 3_729_000].map(clockFace)).toEqual(['0:00', '1:05', '9:59', '1:02:09']);
  });
});

describe('The winner', () => {
  const scores = (...totals: (number | null)[]) => {
    const { playtest } = blank();
    return { ...playtest, players: playtest.players.map((player, i) => ({ ...player, total: totals[i]! })) };
  };

  it('is whoever has the most points', () => {
    expect(withWinner({ ...scores(10, 30, 20, 5), winners: [0] }).winners).toEqual([1]);
  });

  it('is ticked by hand after a tie, among those who tied', () => {
    const tied = { ...scores(30, 30, 20, 5), winners: [0, 2] };
    expect(withWinner(tied).winners).toEqual([0]);
  });

  it('is ticked by hand when some points are missing', () => {
    expect(withWinner({ ...scores(30, null, 20, 5), winners: [2] }).winners).toEqual([2]);
  });
});
