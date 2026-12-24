import { HOUSE_IDS, HOUSES, plural, SCORE_SOURCE_NAMES, SCORE_SOURCES, type HouseId } from '@game/data';
import { BLUEPRINT, HOUSE_TOLERANCE, SCORE_TOLERANCE } from './blueprint.ts';
import { differs, mean, quantile, rateOf, type Rate } from './stats.ts';
import type { Share, Tally } from './tally.ts';

export const percent = (value: number, digits = 1) => `${(100 * value).toFixed(digits)}%`;

export const whole = (value: number) => Math.round(value).toLocaleString('en-GB');

export const rate = (share: Share): Rate => rateOf(share.wins, share.appearances);

export const fairShare = (tally: Tally) => 1 / tally.seats.length;

/** Average distance of a House from its fair share: 0 would be perfect balance. */
export function imbalance(tally: Tally): number {
  const fair = fairShare(tally);
  return HOUSE_IDS.reduce((sum, house) => sum + Math.abs(rate(tally.houses[house]).rate - fair), 0) / HOUSE_IDS.length;
}

function strongestAndWeakest(tally: Tally): [HouseId, HouseId] {
  const ordered = [...HOUSE_IDS].sort((a, b) => rate(tally.houses[b]).rate - rate(tally.houses[a]).rate);
  return [ordered[0]!, ordered[ordered.length - 1]!];
}

/** The report's main points for one table size, in plain sentences. */
export function describeTally(tally: Tally): string[] {
  const fair = fairShare(tally);
  const [best, worst] = strongestAndWeakest(tally);
  const high = rate(tally.houses[best]);
  const low = rate(tally.houses[worst]);
  const lines: string[] = [];

  const strong = high.low > fair;
  const weak = low.high < fair;
  if (strong || weak) {
    lines.push(
      `${HOUSES[best].name} is the strongest House. It wins ${percent(high.rate)} of its games, where an even share is ${percent(fair)}. ${HOUSES[worst].name} is the weakest, at ${percent(low.rate)}.`,
    );
  } else {
    lines.push(`No House is clearly stronger or weaker than an even share of ${percent(fair)}.`);
  }

  const seats = tally.seats.map(rate);
  const unfair = seats.some((seat) => seat.low > fair || seat.high < fair);
  const first = seats[0]!;
  const last = seats[seats.length - 1]!;
  lines.push(
    unfair
      ? `Turn order matters a little: the first player wins ${percent(first.rate)} and the last ${percent(last.rate)}.`
      : `Turn order makes no difference that these games can show: the first player wins ${percent(first.rate)} and the last ${percent(last.rate)}.`,
  );

  const margin = quantile(tally.margins, 0.5);
  lines.push(
    `An average player scores ${mean(tally.scores).toFixed(1)} and an average winner ${mean(tally.winningScores).toFixed(1)}. Half of all games are won by ${margin} ${plural(margin, 'point')} or fewer.`,
  );

  if (tally.leader.clear > 0) {
    const leader = tally.leader.won / tally.leader.clear;
    const reading = leader < 0.5 ? 'so the game is still open at that point' : 'so the lead is hard to take back';
    lines.push(`Whoever leads alone after flood 3 goes on to win ${percent(leader, 0)} of the time, ${reading}.`);
  }

  const all = SCORE_SOURCES.reduce((sum, source) => sum + tally.sources[source], 0);
  const biggest = [...SCORE_SOURCES].sort((a, b) => tally.sources[b] - tally.sources[a])[0]!;
  lines.push(`${SCORE_SOURCE_NAMES[biggest]} bring in ${percent(tally.sources[biggest] / all, 0)} of all points.`);

  lines.push(
    `From one flood to the next, the river stays in the same district ${percent(tally.river.sameDistrict / Math.max(1, tally.river.compared), 0)} of the time.`,
  );
  return lines;
}

export interface Verdict {
  helps: 'yes' | 'partly' | 'no' | 'unclear';
  lines: string[];
}

/** What a changed rule did to the balance between the Houses. */
export function judgeChange(before: Tally, now: Tally): Verdict {
  const fair = fairShare(now);
  const lines: string[] = [];
  for (const house of HOUSE_IDS) {
    const a = rate(before.houses[house]);
    const b = rate(now.houses[house]);
    if (differs(a, b)) {
      const way = b.rate > a.rate ? 'rises' : 'falls';
      const better = Math.abs(b.rate - fair) < Math.abs(a.rate - fair) ? 'closer to' : 'further from';
      lines.push(
        `${HOUSES[house].name} ${way} from ${percent(a.rate)} to ${percent(b.rate)}, ${better} an even share of ${percent(fair)}.`,
      );
    }
  }
  const was = imbalance(before);
  const is = imbalance(now);
  if (lines.length === 0) {
    lines.push('No House changed by more than chance would explain.');
    return { helps: 'unclear', lines };
  }
  lines.push(
    `On average a House is now ${(100 * is).toFixed(1)} points away from an even share. Before the change it was ${(100 * was).toFixed(1)}.`,
  );
  const [best, worst] = strongestAndWeakest(now);
  const high = rate(now.houses[best]).rate / fair;
  const low = rate(now.houses[worst]).rate / fair;
  const settled = high <= 1 + HOUSE_TOLERANCE && low >= 1 - HOUSE_TOLERANCE;
  if (!settled) {
    lines.push(
      `${HOUSES[best].name} still wins ${high.toFixed(1)} times an even share, and ${HOUSES[worst].name} ${low.toFixed(1)} times.`,
    );
  }
  const helps = is >= was * 0.95 ? 'no' : settled ? 'yes' : 'partly';
  return { helps, lines };
}

export interface BlueprintLine {
  house: HouseId;
  /** Win rates between 0 and 1. */
  blueprint: number;
  ours: number;
  /** Win rate divided by an even share. */
  blueprintRatio: number;
  ourRatio: number;
  within: boolean;
}

export interface BlueprintComparison {
  lines: BlueprintLine[];
  score: { blueprint: number; ours: number; difference: number; within: boolean };
}

/** Puts a tally beside the blueprint's table, or returns null for a table size it does not cover. */
export function compareWithBlueprint(tally: Tally): BlueprintComparison | null {
  const target = BLUEPRINT[tally.seats.length];
  if (!target) return null;
  const fair = fairShare(tally);
  const lines = HOUSE_IDS.map((house): BlueprintLine => {
    const blueprint = target.houses[house] / 100;
    const ours = rate(tally.houses[house]).rate;
    return {
      house,
      blueprint,
      ours,
      blueprintRatio: blueprint / fair,
      ourRatio: ours / fair,
      within: Math.abs(ours / fair - blueprint / fair) <= HOUSE_TOLERANCE,
    };
  });
  const ours = mean(tally.scores);
  const difference = ours / target.meanScore - 1;
  return { lines, score: { blueprint: target.meanScore, ours, difference, within: Math.abs(difference) <= SCORE_TOLERANCE } };
}
