import { TIMED_PHASES, type TimedPhase } from '@game/data';
import type { GameMode } from '@game/engine';
import { floodsIn, noTimes, type Playtest } from '@game/records';

/** One part of the evening, in the order they are played. Placing pieces and final scoring belong to no flood. */
export interface TableStep {
  flood: number;
  part: TimedPhase | null;
  name: string;
}

export function tableSteps(mode: GameMode): TableStep[] {
  const floods = Array.from({ length: floodsIn(mode) }, (_, i) => i + 1);
  return [
    { flood: 0, part: null, name: 'Placing the first steadings' },
    ...floods.flatMap((flood) => TIMED_PHASES.map(({ id, name }): TableStep => ({ flood, part: id, name: `Flood ${flood}, ${name}` }))),
    { flood: 0, part: null, name: 'Final scores' },
  ];
}

/** The clock on the table. It counts from moments, not from ticks, so a phone may sleep in between. */
export interface TableClock {
  /** Where the game is, in `tableSteps`. */
  step: number;
  /** Since when it has been running, or null while it is paused. */
  since: number | null;
  /** Milliseconds that have been counted, in all and in this step. */
  total: number;
  here: number;
}

/** The part of a draft that the clock changes. */
export interface Timed {
  playtest: Playtest;
  clock: TableClock | null;
}

/** Milliseconds this step and the whole game have taken, up to now. */
export function reading(clock: TableClock, now: number): { here: number; total: number } {
  const running = clock.since === null ? 0 : Math.max(0, now - clock.since);
  return { here: clock.here + running, total: clock.total + running };
}

export const beginClock = (timed: Timed, now: number): Timed => ({ ...timed, clock: { step: 0, since: now, total: 0, here: 0 } });

const known = (seconds: number | null | undefined) => seconds ?? 0;

/** Moves to another step. What this one took is written into its place in the table of times. */
function moveTo(timed: Timed, step: number, now: number): Timed {
  const { playtest, clock } = timed;
  if (!clock) return timed;
  const steps = tableSteps(playtest.mode);
  const { here, total } = reading(clock, now);
  const from = steps[clock.step];
  let { times } = playtest;
  if (from?.part) {
    times = Array.from({ length: Math.max(times.length, from.flood) }, (_, i) => times[i] ?? noTimes());
    times[from.flood - 1] = { ...times[from.flood - 1]!, [from.part]: Math.round(here / 1000) };
  }
  const next = steps[step];
  const before = next?.part ? known(times[next.flood - 1]?.[next.part]) * 1000 : 0;
  return { playtest: { ...playtest, times }, clock: { step, since: clock.since === null ? null : now, total, here: before } };
}

/** On to the next step. After the final scores the clock stops, and the length of the whole game is written down. */
export function goOn(timed: Timed, now: number): Timed {
  const { playtest, clock } = timed;
  if (!clock) return timed;
  if (clock.step < tableSteps(playtest.mode).length - 1) return moveTo(timed, clock.step + 1, now);
  return endClock(timed, now);
}

/** Back to the step before, which goes on counting from where it stopped. */
export function goBack(timed: Timed, now: number): Timed {
  return timed.clock && timed.clock.step > 0 ? moveTo(timed, timed.clock.step - 1, now) : timed;
}

/** The table has stopped, whether or not the game was finished. */
export function endClock(timed: Timed, now: number): Timed {
  const { clock } = timed;
  if (!clock) return timed;
  const { playtest } = moveTo(timed, clock.step, now);
  return { playtest: { ...playtest, minutes: Math.round(reading(clock, now).total / 60_000) }, clock: null };
}

export function pauseClock({ playtest, clock }: Timed, now: number): Timed {
  return { playtest, clock: clock && { ...clock, ...reading(clock, now), since: null } };
}

export function resumeClock({ playtest, clock }: Timed, now: number): Timed {
  return { playtest, clock: clock && { ...clock, since: clock.since ?? now } };
}

/** "4:05", or "1:02:09" once an hour has passed. */
export function clockFace(milliseconds: number): string {
  const seconds = Math.floor(milliseconds / 1000);
  const two = (value: number) => String(value).padStart(2, '0');
  const minutes = Math.floor(seconds / 60);
  return minutes < 60 ? `${minutes}:${two(seconds % 60)}` : `${Math.floor(minutes / 60)}:${two(minutes % 60)}:${two(seconds % 60)}`;
}
