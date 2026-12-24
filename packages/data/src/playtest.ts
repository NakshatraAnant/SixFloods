/**
 * What is recorded about a playtest. The printed session sheet and the studio's form use the same words,
 * so a sheet filled in by hand can be typed in without guessing.
 */
export const PLAYTEST_WORDS = {
  date: 'Date',
  city: 'City',
  venue: 'Venue',
  host: 'Host',
  version: 'Rules version',
  outside: 'An outside group: nobody here knew the game or its makers',
  mode: 'Game played',
  shortWorks: 'Short Works',
  player: 'Name or initials',
  playedBefore: 'Played before',
  house: 'House',
  first: 'First player',
  total: 'Total',
  wrongFlips: 'Cards turned the wrong way',
  reveals: 'Cards turned over in all',
  pledgesMade: 'Pledges made',
  pledgesBroken: 'Pledges broken',
  wrongRules: 'Rules looked up or played wrongly',
  remove: 'What would you take out?',
  quotes: 'Exact words',
  enjoyment: 'How much did you enjoy it, from 0 to 10?',
  again: 'Would you play again this week?',
  price: 'What would you pay for it, in rupees?',
} as const;

/** The parts of a flood that are timed. */
export const TIMED_PHASES = [
  { id: 'works', name: 'Works' },
  { id: 'parley', name: 'Parley' },
  { id: 'commit', name: 'Commit' },
  { id: 'river', name: 'River' },
  { id: 'harvest', name: 'Harvest' },
] as const;
export type TimedPhase = (typeof TIMED_PHASES)[number]['id'];

/** Enjoyment is scored from 0 to this. */
export const ENJOYMENT_MAX = 10;
