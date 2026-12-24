import { DISTRICT_COUNT, HOUSE_IDS, SCORE_SOURCES, TIER_COUNT } from '@game/data';
import { rate } from './findings.ts';
import { mean, total } from './stats.ts';
import type { Tally } from './tally.ts';

/** Checks that a tally adds up and looks like a real game. Returns what is wrong, in words. */
export function problemsWith(tally: Tally, games: number, floods: number): string[] {
  const problems: string[] = [];
  const players = tally.seats.length;
  const expect = (what: string, found: number, wanted: number) => {
    if (Math.abs(found - wanted) > 1e-6 * Math.max(1, Math.abs(wanted))) problems.push(`${what}: found ${found}, expected ${wanted}`);
  };
  const between = (what: string, found: number, low: number, high: number) => {
    if (!(found >= low && found <= high)) problems.push(`${what}: ${found.toFixed(3)} is outside ${low} to ${high}`);
  };
  const sum = (values: number[]) => values.reduce((a, b) => a + b, 0);

  expect('Games played', tally.games, games);
  expect('Floods played', tally.floods, games * floods);
  expect('Districts flooded', sum(tally.flooded), games * floods * TIER_COUNT);
  for (const [name, shares] of [
    ['Houses', Object.values(tally.houses)],
    ['Seats', tally.seats],
    ['Kinds of bot', Object.values(tally.styles)],
  ] as const) {
    expect(`${name}: appearances`, sum(shares.map((s) => s.appearances)), games * players);
    expect(`${name}: wins`, sum(shares.map((s) => s.wins)), games);
  }
  expect('Scores counted', total(tally.scores), games * players);
  expect('Winning margins counted', total(tally.margins), games);
  expect('Endings counted', sum(Object.values(tally.endings)), games);
  expect(
    'Points by source against final scores',
    sum(SCORE_SOURCES.map((source) => tally.sources[source])) / (games * players),
    mean(tally.scores),
  );

  // Wide limits: they catch a broken rule or bot, not an unbalanced House.
  between('Mean score', mean(tally.scores), 30, 110);
  between('Share of tiers tied', (tally.river.tiedOldBed + tally.river.tiedWind) / tally.river.tiers, 0.01, 0.2);
  for (const house of HOUSE_IDS) between(`${house} wins, times an even share`, rate(tally.houses[house]).rate * players, 0.2, 4);
  for (let d = 0; d < DISTRICT_COUNT; d++) if (tally.flooded[d] === 0) problems.push(`District ${d} never flooded`);
  // The board is the same from both sides, so west and east must come out alike.
  const west = tally.flooded[0]! / (tally.flooded[0]! + tally.flooded[1]!);
  between('Share of floods going west at tier I', west, 0.46, 0.54);
  return problems;
}
