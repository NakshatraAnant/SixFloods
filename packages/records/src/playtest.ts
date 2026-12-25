import { type HouseId, RULES, SCORE_SOURCES, type ScoreSource, TIMED_PHASES, type TimedPhase } from '@game/data';
import type { GameMode, PlayerView, Seat, Sources } from '@game/engine';
import { median } from './rates.ts';

/** Where a game was played: on paper, on one screen, or in an online room. */
export const PLACES = ['table', 'screen', 'online'] as const;
export type Place = (typeof PLACES)[number];

/** One player, by seat. */
export interface PlayerRecord {
  /** A name or initials at a table. Always empty for games on screens. */
  name: string;
  /** Played by the computer. */
  bot: boolean;
  playedBefore: boolean | null;
  house: HouseId | null;
  /** Null where nobody wrote the points down by source. */
  sources: Record<ScoreSource, number> | null;
  total: number | null;
  enjoyment: number | null;
  /** Would play again this week. */
  again: boolean | null;
  /** What they would pay, in rupees. */
  price: number | null;
}

/** Seconds spent on each part of one flood. Null where nobody timed it. */
export type FloodTimes = Record<TimedPhase, number | null>;

export const TROUBLES = ['looked up', 'played wrongly'] as const;
export interface RuleTrouble {
  /** The section of the rulebook it is about. */
  rule: string;
  kind: (typeof TROUBLES)[number];
  note: string;
}

/**
 * What is written down about one game. A game on paper and a game on screens fill in the same record.
 * Null always means that nobody recorded it, never zero.
 */
export interface Playtest {
  id: string;
  /** When it was first saved. */
  at: string;
  place: Place;
  /** Invented by the demo command. */
  demo: boolean;
  /** The day it was played, as year-month-day. */
  date: string;
  city: string;
  venue: string;
  host: string;
  /** A group that knew neither the game nor its makers. */
  outside: boolean | null;
  version: string;
  mode: GameMode;
  shortWorks: boolean;
  housePowers: boolean;
  firstPlayer: Seat | null;
  players: PlayerRecord[];
  /** More than one only when the win was shared. */
  winners: Seat[];
  /** How good the computer players were, if there were any. */
  level: string | null;
  /** One entry for each flood. */
  times: FloodTimes[];
  /** The whole game, from the first piece placed to the final scores. */
  minutes: number | null;
  cardsTurned: number | null;
  cardsTurnedWrongly: number | null;
  pledgesMade: number | null;
  pledgesBroken: number | null;
  rules: RuleTrouble[];
  /** The group asked to play again within the week. */
  groupAgain: boolean | null;
  /** What players would take out, one thing each. */
  remove: string[];
  /** Exact words, one remark each. */
  quotes: string[];
}

/** What anyone who played on a screen may add afterwards. */
export type Answers = Pick<PlayerRecord, 'enjoyment' | 'again' | 'price'> & { remove: string; quote: string };

/** The longest texts and largest numbers a record takes. */
export const PLAYTEST_LIMITS = {
  line: 80,
  remark: 600,
  remarks: 60,
  troubles: 80,
  points: 500,
  cards: 500,
  pledges: 200,
  minutes: 24 * 60,
  rupees: 100_000,
} as const;

export const noTimes = (): FloodTimes => ({ works: null, parley: null, commit: null, river: null, harvest: null });

export const emptyPlayer = (): PlayerRecord => ({
  name: '',
  bot: false,
  playedBefore: null,
  house: null,
  sources: null,
  total: null,
  enjoyment: null,
  again: null,
  price: null,
});

/** The day on the clock where this runs, as year-month-day. */
export function dayOf(moment: Date): string {
  const two = (value: number) => String(value).padStart(2, '0');
  return `${moment.getFullYear()}-${two(moment.getMonth() + 1)}-${two(moment.getDate())}`;
}

/** "2026-12-25" as "25 December 2026". */
export const longDate = (day: string) =>
  new Date(`${day}T12:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });

/** A blank record for a game at a table. */
export function emptyPlaytest(id: string, date: string, players = 6): Playtest {
  return {
    id,
    at: '',
    place: 'table',
    demo: false,
    date,
    city: '',
    venue: '',
    host: '',
    outside: null,
    version: RULES.version,
    mode: 'first-flood',
    shortWorks: players >= RULES.largeTableFrom,
    housePowers: false,
    firstPlayer: null,
    players: Array.from({ length: players }, emptyPlayer),
    winners: [],
    level: null,
    times: [],
    minutes: null,
    cardsTurned: null,
    cardsTurnedWrongly: null,
    pledgesMade: null,
    pledgesBroken: null,
    rules: [],
    groupAgain: null,
    remove: [],
    quotes: [],
  };
}

export const floodsIn = (mode: GameMode) => (mode === 'full' ? RULES.floods : RULES.firstFloodFloods);

/** Works actions in one flood: everyone takes exactly one in each round. */
export function actionsPerFlood({ players, shortWorks }: Pick<Playtest, 'players' | 'shortWorks'>): number {
  return players.length * (shortWorks ? RULES.shortWorksRounds : RULES.worksRounds);
}

/** The points of a player: added up from their sources, or as written down. */
export function totalOf(player: Pick<PlayerRecord, 'sources' | 'total'>): number | null {
  return player.sources ? SCORE_SOURCES.reduce((sum, source) => sum + player.sources![source], 0) : player.total;
}

/** Seats with the most points, if everyone's points are known. */
export function leaders(players: PlayerRecord[]): Seat[] {
  const totals = players.map(totalOf);
  if (totals.some((total) => total === null)) return [];
  const most = Math.max(...(totals as number[]));
  return totals.flatMap((total, seat) => (total === most ? [seat] : []));
}

/** What cannot be true of any game, whoever wrote it down. Null if nothing is wrong. */
export function impossible({ players, winners, firstPlayer, ...game }: Playtest): string | null {
  const houses = players.flatMap((player) => player.house ?? []);
  if (new Set(houses).size < houses.length) return 'Two players have the same House.';
  if (new Set(winners).size < winners.length || [...winners, firstPlayer ?? 0].some((seat) => seat >= players.length))
    return 'The first player or the winner is not at the table.';
  if (game.cardsTurnedWrongly !== null && game.cardsTurned !== null && game.cardsTurnedWrongly > game.cardsTurned)
    return 'More cards were turned the wrong way than were turned over in all.';
  if (game.pledgesBroken !== null && game.pledgesMade !== null && game.pledgesBroken > game.pledgesMade)
    return 'More pledges were broken than were made.';
  return null;
}

/** The time that was measured, in seconds, or null if nothing was. */
export function timed(times: FloodTimes[]): number | null {
  const known = times.flatMap((flood) => TIMED_PHASES.flatMap(({ id }) => flood[id] ?? []));
  return known.length > 0 ? known.reduce((sum, seconds) => sum + seconds, 0) : null;
}

/** What one screen measured while its game was played. */
export interface ScreenReport {
  times: FloodTimes[];
  /** From the first piece placed to the final scores, or null if this screen did not see all of it. */
  seconds: number | null;
  /** Sections of the rulebook that were opened during the game. */
  lookedUp: string[];
}

/** What is known about a game on a screen that its last view does not say. */
export interface ScreenFacts extends ScreenReport {
  id: string;
  seconds: number;
  ended: Date;
  place: 'screen' | 'online';
  bots: readonly Seat[];
  level: string;
}

/** The record of a finished game on screens. It holds no names and nothing anyone wrote. */
export function recordOf(view: PlayerView, facts: ScreenFacts): Playtest {
  const { config, players, result, pledges } = view;
  if (!result) throw new Error('Only a finished game can be recorded.');
  return {
    ...emptyPlaytest(facts.id, dayOf(facts.ended), players.length),
    at: facts.ended.toISOString(),
    place: facts.place,
    version: view.rules.version,
    mode: config.mode,
    shortWorks: config.shortWorks,
    housePowers: config.housePowers,
    players: players.map((player, seat) => ({
      ...emptyPlayer(),
      bot: facts.bots.includes(seat),
      house: player.house,
      sources: { ...(player.sources satisfies Sources) },
      total: player.points,
    })),
    winners: [...result.winners],
    level: facts.bots.length > 0 ? facts.level : null,
    times: facts.times,
    minutes: inMinutes(facts.seconds),
    pledgesMade: config.pledges ? pledges.length : null,
    pledgesBroken: config.pledges ? pledges.filter((pledge) => pledge.status === 'broken').length : null,
    rules: lookups(facts.lookedUp),
  };
}

const inMinutes = (seconds: number) => Math.round((seconds / 60) * 10) / 10;
const lookups = (rules: readonly string[]) =>
  rules.slice(0, PLAYTEST_LIMITS.troubles).map((rule): RuleTrouble => ({ rule, kind: 'looked up', note: '' }));

/** Puts together what several screens measured in the same game: the middle time of each part, and every rule that was opened. */
export function withReports(playtest: Playtest, reports: readonly ScreenReport[]): Playtest {
  if (reports.length === 0) return playtest;
  const middle = (values: (number | null | undefined)[]) => {
    const seconds = median(values.filter((value) => value !== null && value !== undefined));
    return seconds === null ? null : Math.round(seconds);
  };
  const floods = Math.max(...reports.map((report) => report.times.length));
  const whole = middle(reports.map((report) => report.seconds));
  return {
    ...playtest,
    times: Array.from({ length: floods }, (_, flood) => {
      const times = noTimes();
      for (const { id } of TIMED_PHASES) times[id] = middle(reports.map((report) => report.times[flood]?.[id]));
      return times;
    }),
    minutes: whole === null ? playtest.minutes : inMinutes(whole),
    rules: lookups(reports.flatMap((report) => report.lookedUp)),
  };
}

/** Adds what one player said afterwards. */
export function withAnswers(playtest: Playtest, seat: Seat, { remove, quote, ...answers }: Answers): Playtest {
  return {
    ...playtest,
    players: playtest.players.map((player, i) => (i === seat ? { ...player, ...answers } : player)),
    remove: remove ? [...playtest.remove, remove] : playtest.remove,
    quotes: quote ? [...playtest.quotes, quote] : playtest.quotes,
  };
}
