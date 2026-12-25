import { ENJOYMENT_MAX, RULES } from '@game/data';
import type { GameMode } from '@game/engine';
import { actionsPerFlood, type PlayerRecord, type Playtest, type RuleTrouble, type TROUBLES } from './playtest.ts';
import { median, type Rate, rateOf } from './rates.ts';

/**
 * Results of different kinds are never added together: people at a table, people on screens, games in which the
 * computer had a seat, and games the simulator played by itself.
 */
export const KINDS = {
  table: { name: 'At a table', about: 'Games on paper, written down by whoever hosted them.' },
  people: { name: 'On screens, people only', about: 'Finished games on one screen or online, without computer players.' },
  mixed: {
    name: 'On screens, with the computer',
    about: 'Finished games in which the computer had at least one seat. People and computer players are counted apart.',
  },
} as const;
export type Kind = keyof typeof KINDS;

export function kindOf(playtest: Playtest): Kind {
  if (playtest.place === 'table') return 'table';
  return playtest.players.some((player) => player.bot) ? 'mixed' : 'people';
}

/** Below this many appearances a win rate says nothing, so none is shown. */
export const FEWEST_APPEARANCES = 40;

/** How often something won, beside how often it would have won if every seat were equal. */
export interface Standing<K> extends Rate {
  key: K;
  /** A shared win counts as part of a win. */
  wins: number;
  /** The even share, given how many players were at each table. */
  fair: number;
  /** False while there are too few games to tell. */
  enough: boolean;
}

/** Win rates of the players that `key` sorts into groups. Players it answers with null are left out. */
export function standings<K>(
  playtests: readonly Playtest[],
  key: (player: PlayerRecord, seat: number) => K | null,
  order: readonly K[],
): Standing<K>[] {
  const sums = new Map(order.map((each) => [each, { appearances: 0, wins: 0, fair: 0 }]));
  for (const { players, winners } of playtests) {
    if (winners.length === 0) continue;
    players.forEach((player, seat) => {
      const group = key(player, seat);
      const sum = group === null ? undefined : sums.get(group);
      if (!sum) return;
      sum.appearances++;
      sum.fair += 1 / players.length;
      if (winners.includes(seat)) sum.wins += 1 / winners.length;
    });
  }
  return order.map((each) => {
    const { appearances, wins, fair } = sums.get(each)!;
    return {
      key: each,
      wins,
      fair: appearances === 0 ? 0 : fair / appearances,
      enough: appearances >= FEWEST_APPEARANCES,
      ...rateOf(wins, appearances),
    };
  });
}

/** How long games of one size take. */
export interface Pace {
  players: number;
  games: number;
  /** The middle game, in minutes. */
  minutes: number | null;
  /** The middle flood, in seconds, counting only floods timed from start to end. */
  flood: number | null;
  /** The middle Works action, in seconds. */
  action: number | null;
}

export function pace(playtests: readonly Playtest[]): Pace[] {
  const sizes = [...new Set(playtests.map((playtest) => playtest.players.length))].sort((a, b) => a - b);
  return sizes.map((players) => {
    const games = playtests.filter((playtest) => playtest.players.length === players);
    const known = <T>(values: (T | null)[]) => values.filter((value) => value !== null);
    return {
      players,
      games: games.length,
      minutes: median(known(games.map((game) => game.minutes))),
      flood: median(
        known(
          games.flatMap((game) =>
            game.times.map((flood) => {
              const parts = Object.values(flood);
              return parts.some((part) => part === null) ? null : (parts as number[]).reduce((sum, part) => sum + part, 0);
            }),
          ),
        ),
      ),
      action: median(
        known(games.flatMap((game) => game.times.map(({ works }) => (works === null ? null : works / actionsPerFlood(game))))),
      ),
    };
  });
}

/** What people said. Computer players are never asked. */
export interface Opinions {
  /** How many gave each mark, from 0 to 10. */
  enjoyment: number[];
  enjoyed: number | null;
  again: Rate;
  /** What they would pay, lowest first. */
  prices: number[];
}

export function opinions(playtests: readonly Playtest[]): Opinions {
  const people = playtests.flatMap((playtest) => playtest.players.filter((player) => !player.bot));
  const marks = people.flatMap((player) => player.enjoyment ?? []);
  const asked = people.flatMap((player) => player.again ?? []);
  return {
    enjoyment: Array.from({ length: ENJOYMENT_MAX + 1 }, (_, mark) => marks.filter((each) => each === mark).length),
    enjoyed: median(marks),
    again: rateOf(asked.filter(Boolean).length, asked.length),
    prices: people.flatMap((player) => player.price ?? []).sort((a, b) => a - b),
  };
}

/** A rule that stopped people, and how many times. */
export interface Stumble {
  rule: string;
  lookedUp: number;
  wrong: number;
  /** In how many different games. */
  games: number;
  notes: string[];
}

export function stumbles(playtests: readonly Playtest[]): Stumble[] {
  const found = new Map<string, { troubles: RuleTrouble[]; games: Set<string> }>();
  for (const { id, rules } of playtests) {
    for (const trouble of rules) {
      const entry = found.get(trouble.rule) ?? { troubles: [], games: new Set<string>() };
      entry.troubles.push(trouble);
      entry.games.add(id);
      found.set(trouble.rule, entry);
    }
  }
  const times = (troubles: RuleTrouble[], kind: (typeof TROUBLES)[number]) => troubles.filter((trouble) => trouble.kind === kind).length;
  return [...found]
    .map(([rule, { troubles, games }]) => ({
      rule,
      lookedUp: times(troubles, 'looked up'),
      wrong: times(troubles, 'played wrongly'),
      games: games.size,
      notes: troubles.map((trouble) => trouble.note).filter(Boolean),
    }))
    .sort((a, b) => b.wrong - a.wrong || b.lookedUp - a.lookedUp || a.rule.localeCompare(b.rule));
}

/** Cards turned the wrong way, out of all that were counted. */
export function flips(playtests: readonly Playtest[]): Rate {
  const counted = playtests.filter((playtest) => playtest.cardsTurned && playtest.cardsTurnedWrongly !== null);
  const sum = (field: 'cardsTurned' | 'cardsTurnedWrongly') => counted.reduce((total, playtest) => total + (playtest[field] ?? 0), 0);
  return rateOf(sum('cardsTurnedWrongly'), sum('cardsTurned'));
}

/** Pledges broken, out of all that were counted. */
export function brokenPledges(playtests: readonly Playtest[]): Rate {
  const counted = playtests.filter((playtest) => playtest.pledgesMade && playtest.pledgesBroken !== null);
  const sum = (field: 'pledgesMade' | 'pledgesBroken') => counted.reduce((total, playtest) => total + (playtest[field] ?? 0), 0);
  return rateOf(sum('pledgesBroken'), sum('pledgesMade'));
}

/** Rules versions and game modes play differently, so results are always about one of each. */
export interface Edition {
  version: string;
  mode: GameMode;
}

/** The editions people have played, the most played first. */
export function editions(playtests: readonly Playtest[]): (Edition & { games: number })[] {
  const found = new Map<string, Edition & { games: number }>();
  for (const { version, mode } of playtests) {
    const key = `${version} ${mode}`;
    const entry = found.get(key) ?? { version, mode, games: 0 };
    entry.games++;
    found.set(key, entry);
  }
  return [...found.values()].sort((a, b) => b.games - a.games || a.version.localeCompare(b.version));
}

export const isEdition =
  ({ version, mode }: Edition) =>
  (playtest: Playtest) =>
    playtest.version === version && playtest.mode === mode;

/** The seats there can be, counted from 1 on screen. */
export const SEATS = Array.from({ length: RULES.maxPlayers }, (_, seat) => seat);

/** What the studio keeps from one of the simulator's reports. Nobody played these games. */
export interface SimulatedReport {
  file: string;
  version: string;
  made: string;
  mode: string;
  twoActions: boolean;
  changes: string[];
  sections: {
    players: number;
    games: number;
    houses: Record<string, { appearances: number; wins: number }>;
    seats: { appearances: number; wins: number }[];
  }[];
}
