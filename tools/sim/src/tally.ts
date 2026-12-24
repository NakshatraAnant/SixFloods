import {
  DISTRICT_COUNT,
  districtAt,
  GUILD_IDS,
  HOUSE_IDS,
  SCORE_SOURCES,
  TIER_COUNT,
  type GuildId,
  type HouseId,
  type ScoreSource,
} from '@game/data';
import { STYLES, type Style } from '@game/bots';
import type { GameState, Seat } from '@game/engine';

/** How often something was at the table, and how it did. Shared victories are split. */
export interface Share {
  appearances: number;
  wins: number;
  points: number;
}

/** Running totals for many games at one table size. Everything is a plain sum, so tallies can be added together. */
export interface Tally {
  games: number;
  houses: Record<HouseId, Share>;
  /** By turn order: 0 is the first player, who also places first. */
  seats: Share[];
  styles: Record<Style, Share>;
  /** Final scores of every player: score, then how many players had it. */
  scores: Record<number, number>;
  winningScores: Record<number, number>;
  margins: Record<number, number>;
  leader: { clear: number; won: number };
  sources: Record<ScoreSource, number>;
  winnerSources: Record<ScoreSource, number>;
  houseSources: Record<HouseId, Record<ScoreSource, number>>;
  floods: number;
  /** Times each district was flooded. */
  flooded: number[];
  river: { tiers: number; compared: number; sameDistrict: number; tiedOldBed: number; tiedWind: number };
  endings: { points: number; grain: number; pieces: number; shared: number };
  pledges: { kept: number; broken: number };
  guild: Record<GuildId, Share>;
}

const share = (): Share => ({ appearances: 0, wins: 0, points: 0 });

function table<K extends string, V>(keys: readonly K[], make: () => V): Record<K, V> {
  return Object.fromEntries(keys.map((key) => [key, make()])) as Record<K, V>;
}

export function emptyTally(players: number): Tally {
  return {
    games: 0,
    houses: table(HOUSE_IDS, share),
    seats: Array.from({ length: players }, share),
    styles: table(STYLES, share),
    scores: {},
    winningScores: {},
    margins: {},
    leader: { clear: 0, won: 0 },
    sources: table(SCORE_SOURCES, () => 0),
    winnerSources: table(SCORE_SOURCES, () => 0),
    houseSources: table(HOUSE_IDS, () => table(SCORE_SOURCES, () => 0)),
    floods: 0,
    flooded: Array.from({ length: DISTRICT_COUNT }, () => 0),
    river: { tiers: 0, compared: 0, sameDistrict: 0, tiedOldBed: 0, tiedWind: 0 },
    endings: { points: 0, grain: 0, pieces: 0, shared: 0 },
    pledges: { kept: 0, broken: 0 },
    guild: table(GUILD_IDS, share),
  };
}

/** Adds two tallies, field by field. */
export function addTallies<T>(a: T, b: T): T {
  if (typeof a === 'number' && typeof b === 'number') return (a + b) as T;
  if (Array.isArray(a) && Array.isArray(b)) return a.map((value, i) => addTallies(value, b[i])) as T;
  const result: Record<string, unknown> = { ...(a as Record<string, unknown>) };
  for (const [key, value] of Object.entries(b as Record<string, unknown>)) {
    result[key] = key in result ? addTallies(result[key], value) : value;
  }
  return result as T;
}

function add(target: Share, won: number, points: number): void {
  target.appearances++;
  target.wins += won;
  target.points += points;
}

function bump(target: Record<number, number>, key: number): void {
  target[key] = (target[key] ?? 0) + 1;
}

/** Things a finished game no longer remembers, noted while it was played. */
export interface Notes {
  firstPlayer: Seat;
  /** The one player ahead after flood 3, or null if several were level. */
  leaderAfterThree: Seat | null;
  kept: number;
  broken: number;
  tiedOldBed: number;
  tiedWind: number;
}

/** The flood after which the brief asks who is leading. */
export const LEADER_FLOOD = 3;

/** Watches a game as it is played. Pass the returned function to `playGame`. */
export function takeNotes(): { notes: Notes; watch: (state: GameState) => void } {
  const notes: Notes = { firstPlayer: 0, leaderAfterThree: null, kept: 0, broken: 0, tiedOldBed: 0, tiedWind: 0 };
  let begun = false;
  let judged = 0;
  const watch = (state: GameState) => {
    if (!begun) {
      begun = true;
      notes.firstPlayer = state.firstVoice;
    }
    // Reveals and pledges are cleared when the next flood begins, so count them once, at the harvest.
    if (state.phase === 'beside' && judged < state.flood) {
      judged = state.flood;
      for (const reveal of state.reveals) {
        if (reveal.decidedBy === 'oldBed') notes.tiedOldBed++;
        else if (reveal.decidedBy === 'wind') notes.tiedWind++;
      }
      for (const pledge of state.pledges) {
        if (pledge.status === 'kept') notes.kept++;
        else notes.broken++;
      }
    }
    if (state.flood === LEADER_FLOOD && state.phase === 'silt') {
      const best = Math.max(...state.players.map((p) => p.points));
      const leaders = state.players.flatMap((p, seat) => (p.points === best ? [seat] : []));
      notes.leaderAfterThree = leaders.length === 1 ? leaders[0]! : null;
    }
  };
  return { notes, watch };
}

export function addGame(tally: Tally, game: GameState, styles: Style[], notes: Notes): void {
  const result = game.result;
  if (!result) throw new Error('The game is not finished.');
  const players = game.players.length;
  const wins = (seat: Seat) => (result.winners.includes(seat) ? 1 / result.winners.length : 0);

  tally.games++;
  game.players.forEach((player, seat) => {
    const won = wins(seat);
    add(tally.houses[player.house], won, player.points);
    add(tally.seats[(seat - notes.firstPlayer + players) % players]!, won, player.points);
    add(tally.styles[styles[seat]!], won, player.points);
    bump(tally.scores, player.points);
    for (const source of SCORE_SOURCES) {
      tally.sources[source] += player.sources[source];
      tally.winnerSources[source] += player.sources[source] * won;
      tally.houseSources[player.house][source] += player.sources[source];
    }
    for (const card of new Set(player.guild)) add(tally.guild[card], won, player.points);
    if (player.springTides > 0) add(tally.guild.springTide, won, player.points);
  });

  const ordered = game.players.map((p) => p.points).sort((a, b) => b - a);
  bump(tally.winningScores, ordered[0]!);
  bump(tally.margins, ordered[0]! - ordered[1]!);
  tally.endings[result.decidedBy]++;
  if (notes.leaderAfterThree !== null) {
    tally.leader.clear++;
    tally.leader.won += wins(notes.leaderAfterThree);
  }
  tally.pledges.kept += notes.kept;
  tally.pledges.broken += notes.broken;

  tally.floods += game.courses.length;
  game.courses.forEach((course, flood) => {
    course.forEach((position, index) => {
      const tier = index + 1;
      tally.flooded[districtAt(tier, position)]!++;
      const before = game.courses[flood - 1];
      if (before) {
        tally.river.compared++;
        if (before[index] === position) tally.river.sameDistrict++;
      }
    });
  });
  tally.river.tiers += game.courses.length * TIER_COUNT;
  tally.river.tiedOldBed += notes.tiedOldBed;
  tally.river.tiedWind += notes.tiedWind;
}
