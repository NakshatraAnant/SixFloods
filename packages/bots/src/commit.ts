import { districtAt, TIER_COUNT, type Side } from '@game/data';
import {
  hasPower,
  nextFraction,
  nextInt,
  shuffle,
  type Action,
  type CommittedCard,
  type PlayerView,
  type RngState,
  type Seat,
} from '@game/engine';
import { at, chanceEast, junctionAt } from './lattice.ts';
import { cardGain, readTable, stakesOf, type Stakes, type TableReading } from './stakes.ts';
import { TYPICAL, type Skill, type Temperament } from './styles.ts';

type Plan = (CommittedCard | null)[];

/** A bell-shaped error with the given spread. */
export function error(rng: RngState, spread: number): number {
  if (spread === 0) return 0;
  return spread * (nextFraction(rng) + nextFraction(rng) + nextFraction(rng) + nextFraction(rng) - 2) * 1.73;
}

/**
 * Points each strength costs to spend, if the card wins. Hands refill fast and are cut back to the limit,
 * so spending is nearly free with a full hand and only matters with a thin one.
 */
function spendingCost(view: PlayerView, thrift: number, held: number): number {
  if (view.flood >= view.config.floods) return 0;
  return 0.12 * thrift * Math.max(0, 1 - held / (view.rules.handLimit + 2));
}

/** Sides this seat has promised, by tier, if it means to keep its word. */
function promises(view: PlayerView, t: Temperament, stakes: Stakes, rng: RngState): (Side | null)[] {
  const sides: (Side | null)[] = [null, null, null, null, null];
  for (const pledge of view.pledges) {
    if (pledge.from !== view.viewer || pledge.status !== 'open') continue;
    const cost = -cardGain(stakes, pledge.tier, pledge.side, 2);
    // A convenient promise is always kept. An awkward one is kept as often as the player is honourable.
    if (cost <= 0.3 || nextFraction(rng) < t.honour) sides[pledge.tier - 1] ??= pledge.side;
  }
  return sides;
}

/**
 * Looks down the lattice, then puts the strongest cards in the tiers where the result matters most.
 */
function quickPlan(held: number[], cost: number, stakes: Stakes, spread: number, promised: (Side | null)[], rng: RngState): Plan {
  const hand = [...held].sort((a, b) => b - a);
  const wishes = stakes.preference.map((preference, i) => {
    const felt = preference + error(rng, spread);
    const side = promised[i] ?? (felt >= 0 ? 'E' : 'W');
    return {
      tier: i + 1,
      side,
      promised: promised[i] !== null,
      matters: Math.abs(cardGain(stakes, i + 1, side, 3)) + Math.abs(error(rng, spread / 6)),
    };
  });
  wishes.sort((a, b) => Number(b.promised) - Number(a.promised) || b.matters - a.matters);
  const plan: Plan = [null, null, null, null, null];

  // Promises first, but with the weakest card: only the direction was promised.
  for (const wish of wishes.filter((w) => w.promised)) {
    const helps = cardGain(stakes, wish.tier, wish.side, 3) > 0.3;
    const strength = helps ? hand.shift() : hand.pop();
    if (strength !== undefined) plan[wish.tier - 1] = { strength, side: wish.side };
  }
  for (const wish of wishes.filter((w) => !w.promised)) {
    const strength = hand[0];
    if (strength === undefined) break;
    const gain = cardGain(stakes, wish.tier, wish.side, strength) + error(rng, spread / 8);
    if (gain > cost * strength * 0.6) {
      plan[wish.tier - 1] = { strength, side: wish.side };
      hand.shift();
      continue;
    }
    // Not worth a strong card. A weak one may still tip it.
    const weak = hand[hand.length - 1] as number;
    if (cardGain(stakes, wish.tier, wish.side, weak) > cost * weak * 0.6) {
      plan[wish.tier - 1] = { strength: weak, side: wish.side };
      hand.pop();
    }
  }
  return plan;
}

/** Puts Kesh's marker where two more strength would help most. */
function placeSluice(view: PlayerView, seat: Seat, stakes: Stakes, plan: Plan): number | null {
  if (!hasPower(view, seat, 'kesh')) return null;
  let best: number | null = null;
  let most = Number.NEGATIVE_INFINITY;
  plan.forEach((card, i) => {
    if (!card) return;
    const more =
      cardGain(stakes, i + 1, card.side, card.strength + view.rules.keshSluice) - cardGain(stakes, i + 1, card.side, card.strength);
    if (more > most) {
      most = more;
      best = i + 1;
    }
  });
  return best;
}

// ---------------------------------------------------------------- Hard: search against sampled opponents

const SAMPLES = 48;
/** How far a guess at a rival's wishes may be out, in points. Matches how often bots read each other rightly. */
const RIVAL_DOUBT = 0.8;
const ROUNDS = 6;

interface TierGuess {
  /** The rivals' likely net push, positive to the east, and how far it may be out. */
  mean: number[];
  spread: number[];
}

/** Imagines the rivals' plans many times over, to learn how hard they are likely to push each tier. */
function sampleRivals(view: PlayerView, table: TableReading, rng: RngState): TierGuess {
  const rivals = view.players.flatMap((player, seat) => {
    if (seat === view.viewer) return [];
    // Their hand is hidden, but it can only hold cards that are not in their discards.
    const unseen = [...view.rules.currentDeck, ...Array<number>(player.springTides).fill(view.rules.springTideStrength)];
    for (const card of player.discard) {
      const i = unseen.indexOf(card);
      if (i >= 0) unseen.splice(i, 1);
    }
    const promised: (Side | null)[] = [null, null, null, null, null];
    for (const pledge of view.pledges) if (pledge.from === seat && pledge.status === 'open') promised[pledge.tier - 1] ??= pledge.side;
    const held = view.counts.hands[seat] ?? 0;
    return [{ seat, unseen, held, promised, stakes: stakesOf(view, seat, TYPICAL, table), cost: spendingCost(view, 1, held) }];
  });
  const samples: number[][] = [];
  for (let n = 0; n < SAMPLES; n++) {
    const push = [0, 0, 0, 0, 0];
    for (const rival of rivals) {
      const hand = shuffle(rng, [...rival.unseen]).slice(0, rival.held);
      const plan = quickPlan(hand, rival.cost, rival.stakes, RIVAL_DOUBT, rival.promised, rng);
      const sluice = placeSluice(view, rival.seat, rival.stakes, plan);
      plan.forEach((card, i) => {
        if (!card) return;
        const strength = card.strength + (sluice === i + 1 ? view.rules.keshSluice : 0);
        push[i] = at(push, i) + (card.side === 'E' ? strength : -strength);
      });
    }
    samples.push(push);
  }
  const mean = [0, 1, 2, 3, 4].map((i) => samples.reduce((sum, push) => sum + at(push, i), 0) / SAMPLES);
  const spread = mean.map((m, i) => Math.max(1, Math.sqrt(samples.reduce((sum, push) => sum + (at(push, i) - m) ** 2, 0) / SAMPLES)));
  return { mean, spread };
}

/** What a plan should bring on average, less the cards it would spend. */
function planWorth(stakes: Stakes, guess: TierGuess, plan: Plan, sluice: number | null, sluicePush: number, cost: number): number {
  let reach = [1];
  let worth = 0;
  for (let tier = 1; tier <= TIER_COUNT; tier++) {
    const card = plan[tier - 1];
    const strength = card ? card.strength + (sluice === tier ? sluicePush : 0) : 0;
    const push = at(guess.mean, tier - 1) + (card?.side === 'W' ? -strength : strength);
    // A logistic curve that matches a bell curve with the sampled spread.
    const swing = at(guess.spread, tier - 1) / 1.7;
    const next = new Array<number>(tier + 1).fill(0);
    let wins = 0;
    for (let above = 0; above < tier; above++) {
      const here = at(reach, above);
      const east = here * chanceEast(at(stakes.forecast.standing, junctionAt(tier, above)) + push, swing);
      next[above] = at(next, above) + here - east;
      next[above + 1] = at(next, above + 1) + east;
      wins += card?.side === 'E' ? east : here - east;
    }
    if (card) worth -= wins * cost * card.strength;
    for (let position = 0; position <= tier; position++) worth += at(next, position) * at(stakes.values, districtAt(tier, position));
    reach = next;
  }
  return worth;
}

/** Starts from the quick plan and keeps the best single change, a few times over. */
function searchPlan(
  view: PlayerView,
  t: Temperament,
  table: TableReading,
  stakes: Stakes,
  start: Plan,
  promised: (Side | null)[],
  rng: RngState,
): Plan {
  const seat = view.viewer ?? 0;
  const guess = sampleRivals(view, table, rng);
  const cost = spendingCost(view, t.thrift, view.own?.hand.length ?? 0);
  const worth = (plan: Plan) => planWorth(stakes, guess, plan, placeSluice(view, seat, stakes, plan), view.rules.keshSluice, cost);
  let best = start;
  let most = worth(start);
  for (let round = 0; round < ROUNDS; round++) {
    let improved: Plan | null = null;
    for (const plan of changes(view, best, promised)) {
      const value = worth(plan);
      if (value > most + 0.01) {
        most = value;
        improved = plan;
      }
    }
    if (!improved) break;
    best = improved;
  }
  return best;
}

/** Every plan one step away: change, turn, drop or add one card, or swap two. */
function* changes(view: PlayerView, plan: Plan, promised: (Side | null)[]): Generator<Plan> {
  const free = [...(view.own?.hand ?? [])];
  for (const card of plan) if (card) free.splice(free.indexOf(card.strength), 1);
  for (let i = 0; i < TIER_COUNT; i++) {
    const here = plan[i] ?? null;
    const strengths = new Set(free);
    if (here) strengths.add(here.strength);
    for (const side of ['W', 'E'] as const) {
      if (promised[i] && promised[i] !== side) continue;
      for (const strength of strengths) {
        if (here?.strength === strength && here.side === side) continue;
        const next = [...plan];
        next[i] = { strength, side };
        yield next;
      }
    }
    if (here && !promised[i]) {
      const next = [...plan];
      next[i] = null;
      yield next;
    }
    for (let k = i + 1; k < TIER_COUNT; k++) {
      const there = plan[k] ?? null;
      if (!here || !there || here.strength === there.strength) continue;
      const next = [...plan];
      next[i] = { strength: there.strength, side: here.side };
      next[k] = { strength: here.strength, side: there.side };
      yield next;
    }
  }
}

// ---------------------------------------------------------------- Decisions

export function chooseCommit(view: PlayerView, t: Temperament, skill: Skill, rng: RngState): Action {
  const seat = view.viewer ?? 0;
  const table = readTable(view);
  const stakes = stakesOf(view, seat, t, table);
  const hand = view.own?.hand ?? [];
  const promised = promises(view, t, stakes, rng);
  let plan = quickPlan(hand, spendingCost(view, t.thrift, hand.length), stakes, skill.stakeError, promised, rng);
  if (skill.search) plan = searchPlan(view, t, table, stakes, plan, promised, rng);
  return { type: 'commit', seat, cards: plan, sluice: placeSluice(view, seat, stakes, plan) };
}

/** A player with no plan at all: some cards, some tiers, some directions. */
export function randomCommit(view: PlayerView, rng: RngState): Action {
  const hand = shuffle(rng, [...(view.own?.hand ?? [])]);
  const cards: Plan = Array.from({ length: TIER_COUNT }, () => {
    const strength = nextInt(rng, 4) === 0 ? undefined : hand.pop();
    return strength === undefined ? null : { strength, side: nextInt(rng, 2) === 0 ? 'W' : 'E' };
  });
  const used = cards.flatMap((card, i) => (card ? [i + 1] : []));
  const kesh = view.viewer !== null && hasPower(view, view.viewer, 'kesh');
  return {
    type: 'commit',
    seat: view.viewer ?? 0,
    cards,
    sluice: kesh && used.length > 0 ? (used[nextInt(rng, used.length)] ?? null) : null,
  };
}

/** Yalde, after tier II: turns the card whose new direction helps most, now that the river's place is known. */
export function chooseTurn(view: PlayerView, t: Temperament): Action {
  const seat = view.viewer ?? 0;
  const stakes = stakesOf(view, seat, t, readTable(view));
  let best: Action = { type: 'skip', seat };
  let most = 0.15;
  view.own?.commit.cards.forEach((card, i) => {
    if (!card) return;
    const tier = i + 1;
    // Turning a card moves its whole weight from one side to the other. The crowd forecast leaves this card out.
    const other: Side = card.side === 'E' ? 'W' : 'E';
    let gain = cardGain(stakes, tier, other, card.strength) - cardGain(stakes, tier, card.side, card.strength);
    for (const pledge of view.pledges) {
      if (pledge.from !== seat || pledge.tier !== tier || pledge.status !== 'open') continue;
      gain += pledge.side === other ? view.rules.sealPoints * t.honour : -view.rules.sealPoints * t.honour;
    }
    if (gain > most) {
      most = gain;
      best = { type: 'turnCard', seat, tier };
    }
  });
  return best;
}
