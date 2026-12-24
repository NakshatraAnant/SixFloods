import { count, DISTRICT_COUNT, districtName, forTable, GUILD, neighbours, TIER_COUNT, tierName, type DistrictId } from '@game/data';
import { commissionCost, districtOf, hasPower, permanentGuildCards, pieceIn, playerAt, settleCost, slotLimit } from './helpers.ts';
import type { Action, Bundle, CommittedCard, OwnSecrets, Phase, PublicState, Seat } from './types.ts';

/** Phases that move on by themselves. Send `advance` to take the next step. */
const AUTOMATIC: readonly Phase[] = ['omen', 'river', 'beside', 'under', 'silt', 'scoring'];

/** Keeps the table readable and stops one player flooding the others with offers. */
export const OPEN_OFFER_LIMIT = 3;

export function isAutomatic(phase: Phase): boolean {
  return AUTOMATIC.includes(phase);
}

/** Seats the game is waiting for. Empty when the next step is automatic or the game is over. */
export function waitingFor(s: PublicState): Seat[] {
  if (s.turn !== null) return [s.turn];
  if (s.phase === 'parley' || s.phase === 'commit' || s.phase === 'discard') {
    return s.ready.flatMap((done, seat) => (done ? [] : [seat]));
  }
  return [];
}

const PHASE_NAMES: Record<Phase, string> = {
  setup: 'placing opening steadings',
  omen: 'the Omen',
  works: 'Works',
  slide: "Tiska's slide",
  freeLevee: "Varrun's free levee",
  parley: 'Parley',
  commit: 'Commit',
  river: 'the river running',
  turnCard: "Yalde's turn of a card",
  beside: 'Harvest',
  under: 'Harvest',
  silt: 'Harvest',
  discard: 'discarding',
  scoring: 'final scoring',
  finished: 'the end of the game',
};

export function phaseName(phase: Phase): string {
  return PHASE_NAMES[phase];
}

function notNow(s: PublicState, phase: Phase): string | null {
  return s.phase === phase ? null : `That belongs to ${PHASE_NAMES[phase]}. Now it is ${PHASE_NAMES[s.phase]}.`;
}

function notYourTurn(s: PublicState, seat: Seat): string | null {
  if (s.turn === seat) return null;
  return s.turn === null ? 'Nobody has a turn right now.' : `It is ${playerAt(s, s.turn).name}'s turn.`;
}

function turnIn(s: PublicState, phase: Phase, seat: Seat): string | null {
  return notNow(s, phase) ?? notYourTurn(s, seat);
}

function tooPoor(s: PublicState, seat: Seat, cost: number): string | null {
  const have = playerAt(s, seat).grain;
  return have >= cost ? null : `You need ${cost} grain, you have ${have}.`;
}

function noDistrict(district: DistrictId): string | null {
  return Number.isInteger(district) && district >= 0 && district < DISTRICT_COUNT ? null : 'There is no such district.';
}

function noRoom(s: PublicState, seat: Seat, district: DistrictId): string | null {
  const place = districtOf(s, district);
  if (pieceIn(place, seat)) return `You already have a piece in ${districtName(district)}.`;
  if (place.pieces.length >= slotLimit(s)) return `${districtName(district)} is full.`;
  return null;
}

function badTier(tier: number): string | null {
  return Number.isInteger(tier) && tier >= 1 && tier <= TIER_COUNT ? null : 'There is no such tier.';
}

function badSide(side: unknown): string | null {
  return side === 'W' || side === 'E' ? null : 'Choose west or east.';
}

function badRival(s: PublicState, seat: Seat, to: Seat): string | null {
  if (!s.players[to]) return 'There is no such player.';
  return to === seat ? 'Choose another player, not yourself.' : null;
}

function cannotPay(s: PublicState, seat: Seat, bundle: Bundle, you: boolean): string | null {
  const player = playerAt(s, seat);
  const who = you ? 'You have' : `${player.name} has`;
  if (!Number.isInteger(bundle.grain) || bundle.grain < 0) return 'Grain is given in whole numbers.';
  if (player.grain < bundle.grain) return `${who} only ${player.grain} grain.`;
  if (bundle.pledge) {
    if (!s.config.pledges) return 'There are no pledges in First Flood.';
    const bad = badTier(bundle.pledge.tier) ?? badSide(bundle.pledge.side);
    if (bad) return bad;
    if (player.seals < 1) return `${who} no seal left to pledge with.`;
  }
  return null;
}

const isEmpty = (bundle: Bundle) => bundle.grain === 0 && bundle.pledge === null;

/** True if every wanted card is among those held, counting copies. */
function holds(held: number[], wanted: number[]): boolean {
  const left = [...held];
  for (const card of wanted) {
    const at = left.indexOf(card);
    if (at < 0) return false;
    left.splice(at, 1);
  }
  return true;
}

function badPlan(s: PublicState, seat: Seat, own: OwnSecrets, cards: (CommittedCard | null)[], sluice: number | null) {
  if (cards.length !== TIER_COUNT) return `A plan has one place for each of the ${TIER_COUNT} tiers.`;
  const used: number[] = [];
  for (const card of cards) {
    if (!card) continue;
    const bad = badSide(card.side);
    if (bad) return bad;
    used.push(card.strength);
  }
  const held = [...own.hand];
  for (const card of own.commit.cards) if (card) held.push(card.strength);
  if (!holds(held, used)) return 'You do not hold those cards.';
  if (sluice !== null) {
    if (!hasPower(s, seat, 'kesh')) return 'Only Kesh has the Sluice marker.';
    const bad = badTier(sluice);
    if (bad) return bad;
    if (!cards[sluice - 1]) return 'The Sluice marker goes on a card you have committed.';
  }
  return null;
}

/**
 * Says in plain English why an action is not allowed, or returns null if it is.
 * `own` holds the acting player's hidden cards. It is needed for Commit, Yalde's turn and discards.
 */
export function refusal(s: PublicState, own: OwnSecrets | null, action: Action): string | null {
  if (s.phase === 'finished') return 'The game is over.';
  if ('seat' in action && !s.players[action.seat]) return 'There is no such player.';

  switch (action.type) {
    case 'advance':
      return isAutomatic(s.phase) ? null : `The game is waiting for ${PHASE_NAMES[s.phase]} to finish.`;

    case 'place':
      return turnIn(s, 'setup', action.seat) ?? noDistrict(action.district) ?? noRoom(s, action.seat, action.district);

    case 'settle': {
      const early = turnIn(s, 'works', action.seat) ?? noDistrict(action.district);
      if (early) return early;
      if (playerAt(s, action.seat).steadings < 1) return 'You have no steading left in your supply.';
      return noRoom(s, action.seat, action.district) ?? tooPoor(s, action.seat, settleCost(s, action.seat, action.district));
    }

    case 'raise': {
      const early = turnIn(s, 'works', action.seat) ?? noDistrict(action.district);
      if (early) return early;
      const piece = pieceIn(districtOf(s, action.district), action.seat);
      if (!piece) return `You have no steading in ${districtName(action.district)}.`;
      if (piece.kind === 'stilthouse') return `You already have a stilthouse in ${districtName(action.district)}.`;
      if (playerAt(s, action.seat).stilthouses < 1) return 'You have no stilthouse left in your supply.';
      return tooPoor(s, action.seat, s.rules.raiseCost);
    }

    case 'embank': {
      const early = turnIn(s, 'works', action.seat) ?? noDistrict(action.district);
      if (early) return early;
      const place = districtOf(s, action.district);
      if (pieceIn(place, action.seat)?.kind !== 'steading') {
        return `You need a steading in ${districtName(action.district)} to build a levee there.`;
      }
      if (place.levee !== null) return `${districtName(action.district)} already has a levee.`;
      return tooPoor(s, action.seat, s.rules.embankCost);
    }

    case 'commission': {
      const early = turnIn(s, 'works', action.seat);
      if (early) return early;
      if (!s.config.guildCards) return 'There are no guild cards in First Flood.';
      const card = s.guildRow[action.slot];
      if (!card || card !== action.card) return 'That guild card is not in the row.';
      if (GUILD[card].permanent && permanentGuildCards(playerAt(s, action.seat)) >= s.rules.guildLimit) {
        return `You already hold ${s.rules.guildLimit} guild cards, the most allowed.`;
      }
      return tooPoor(s, action.seat, commissionCost(s, card));
    }

    case 'tithe': {
      const early = turnIn(s, 'works', action.seat);
      if (early) return early;
      if (playerAt(s, action.seat).tithesThisFlood >= s.rules.tithesPerFlood) return 'You have already tithed this flood.';
      return tooPoor(s, action.seat, s.rules.titheCost);
    }

    case 'gather': {
      const early = turnIn(s, 'works', action.seat);
      if (early) return early;
      return action.take === 'grain' || action.take === 'cards' ? null : 'Choose grain or cards.';
    }

    case 'slide': {
      const early = turnIn(s, 'slide', action.seat) ?? noDistrict(action.from) ?? noDistrict(action.to);
      if (early) return early;
      if (pieceIn(districtOf(s, action.from), action.seat)?.kind !== 'steading') {
        return `You have no steading in ${districtName(action.from)}.`;
      }
      if (s.slid.includes(action.from)) return 'You have already moved that steading this flood.';
      if (!neighbours(action.from).includes(action.to)) {
        return 'A steading slides to the next district west or east in the same tier.';
      }
      return noRoom(s, action.seat, action.to);
    }

    case 'freeLevee': {
      const early = turnIn(s, 'freeLevee', action.seat) ?? noDistrict(action.district);
      if (early) return early;
      const place = districtOf(s, action.district);
      if (!pieceIn(place, action.seat)) return `You have no piece in ${districtName(action.district)}.`;
      return place.levee === null ? null : `${districtName(action.district)} already has a levee.`;
    }

    case 'skip':
      if (s.phase !== 'slide' && s.phase !== 'freeLevee' && s.phase !== 'turnCard') return 'There is nothing to skip.';
      return notYourTurn(s, action.seat);

    case 'give': {
      const early = notNow(s, 'parley') ?? badRival(s, action.seat, action.to);
      if (early) return early;
      if (!Number.isInteger(action.grain) || action.grain < 1) return 'Give at least 1 grain.';
      return cannotPay(s, action.seat, { grain: action.grain, pledge: null }, true);
    }

    case 'offer': {
      const early = notNow(s, 'parley') ?? badRival(s, action.seat, action.to);
      if (early) return early;
      if (isEmpty(action.ask)) return 'Ask for something in return. To give freely, use a gift or a pledge.';
      if (s.offers.filter((o) => o.from === action.seat).length >= OPEN_OFFER_LIMIT) {
        return `You already have ${OPEN_OFFER_LIMIT} offers open. Withdraw one first.`;
      }
      return cannotPay(s, action.seat, action.give, true) ?? cannotPay(s, action.to, action.ask, false);
    }

    case 'answer': {
      const early = notNow(s, 'parley');
      if (early) return early;
      const offer = s.offers.find((o) => o.id === action.offer);
      if (!offer || offer.to !== action.seat) return 'That offer is no longer open.';
      if (!action.accept) return null;
      return cannotPay(s, offer.from, offer.give, false) ?? cannotPay(s, offer.to, offer.ask, true);
    }

    case 'withdraw': {
      const early = notNow(s, 'parley');
      if (early) return early;
      const offer = s.offers.find((o) => o.id === action.offer);
      return offer && offer.from === action.seat ? null : 'That offer is no longer open.';
    }

    case 'pledge': {
      const early = notNow(s, 'parley') ?? badRival(s, action.seat, action.to);
      if (early) return early;
      return cannotPay(s, action.seat, { grain: 0, pledge: { tier: action.tier, side: action.side } }, true);
    }

    case 'ready': {
      const early = notNow(s, 'parley');
      if (early) return early;
      if (s.ready[action.seat] === action.ready) return action.ready ? 'You are already ready.' : 'You are still talking.';
      // Otherwise an offer made in the last moment would be lost before anyone had read it.
      const offer = action.ready && s.offers.find((o) => o.to === action.seat);
      return offer ? `Answer ${playerAt(s, offer.from).name}'s offer first.` : null;
    }

    case 'endParley':
      return notNow(s, 'parley');

    case 'putCard':
    case 'takeBack':
    case 'sluice':
    case 'lock':
    case 'commit': {
      const early = notNow(s, 'commit');
      if (early) return early;
      if (s.ready[action.seat]) return 'Your cards are locked.';
      if (!own) return 'Your cards are not in view.';
      return refuseCommit(s, own, action);
    }

    case 'turnCard': {
      const early = turnIn(s, 'turnCard', action.seat) ?? badTier(action.tier);
      if (early) return early;
      if (action.tier <= s.course.length) return `The cards in ${tierName(action.tier)} are already face up.`;
      return own?.commit.cards[action.tier - 1] ? null : `You have no card in ${tierName(action.tier)}.`;
    }

    case 'discard': {
      const early = notNow(s, 'discard');
      if (early) return early;
      if (s.ready[action.seat]) return 'You have no cards to discard.';
      if (!own) return 'Your cards are not in view.';
      const excess = own.hand.length - s.rules.handLimit;
      if (action.cards.length !== excess) return `Discard exactly ${count(excess, 'card')}.`;
      return holds(own.hand, action.cards) ? null : 'You do not hold those cards.';
    }
  }
}

type CommitAction = Extract<Action, { type: 'putCard' | 'takeBack' | 'sluice' | 'lock' | 'commit' }>;

function refuseCommit(s: PublicState, own: OwnSecrets, action: CommitAction): string | null {
  switch (action.type) {
    case 'putCard': {
      const bad = badTier(action.tier) ?? badSide(action.side);
      if (bad) return bad;
      const there = own.commit.cards[action.tier - 1];
      if (there?.strength === action.strength || own.hand.includes(action.strength)) return null;
      return `You have no card of strength ${action.strength}.`;
    }
    case 'takeBack':
      return badTier(action.tier) ?? (own.commit.cards[action.tier - 1] ? null : 'There is no card to take back.');
    case 'sluice':
      if (!hasPower(s, action.seat, 'kesh')) return 'Only Kesh has the Sluice marker.';
      if (action.tier === null) return null;
      return badTier(action.tier) ?? (own.commit.cards[action.tier - 1] ? null : 'The Sluice marker goes on a card you have committed.');
    case 'lock':
      return null;
    case 'commit':
      return badPlan(s, action.seat, own, action.cards, action.sluice);
  }
}

/** Where Tiska could still slide a steading. */
export function possibleSlides(s: PublicState, seat: Seat): { from: DistrictId; to: DistrictId }[] {
  const moves: { from: DistrictId; to: DistrictId }[] = [];
  for (let from = 0; from < DISTRICT_COUNT; from++) {
    if (pieceIn(districtOf(s, from), seat)?.kind !== 'steading' || s.slid.includes(from)) continue;
    for (const to of neighbours(from)) if (!noRoom(s, seat, to)) moves.push({ from, to });
  }
  return moves;
}

export function slidesAllowed(s: PublicState): number {
  return forTable(s.rules, s.players.length).tiskaSlides;
}

export function possibleFreeLevees(s: PublicState, seat: Seat): DistrictId[] {
  const places: DistrictId[] = [];
  for (let d = 0; d < DISTRICT_COUNT; d++) {
    const place = districtOf(s, d);
    if (place.levee === null && pieceIn(place, seat)) places.push(d);
  }
  return places;
}

/** Different ways to pick `size` cards, treating equal strengths as the same card. */
function choices(cards: number[], size: number): number[][] {
  const sorted = [...cards].sort((a, b) => a - b);
  const found: number[][] = [];
  const pick = (start: number, chosen: number[]) => {
    if (chosen.length === size) {
      found.push([...chosen]);
      return;
    }
    for (let i = start; i < sorted.length; i++) {
      if (i > start && sorted[i] === sorted[i - 1]) continue;
      chosen.push(sorted[i] as number);
      pick(i + 1, chosen);
      chosen.pop();
    }
  };
  pick(0, []);
  return found;
}

/**
 * Every action open to a seat. Two things are left out because there is no end to them:
 * two-sided offers, and the one-step `commit`, which does the same as `putCard`, `sluice` and `lock`.
 */
export function openActions(s: PublicState, own: OwnSecrets | null, seat: Seat): Action[] {
  const actions: Action[] = [];
  const add = (action: Action) => {
    if (refusal(s, own, action) === null) actions.push(action);
  };
  const player = s.players[seat];
  if (!player || s.phase === 'finished') return actions;
  if (s.turn !== null && s.turn !== seat) return actions;

  switch (s.phase) {
    case 'setup':
      for (let district = 0; district < DISTRICT_COUNT; district++) add({ type: 'place', seat, district });
      break;

    case 'works':
      for (let district = 0; district < DISTRICT_COUNT; district++) {
        const mine = pieceIn(districtOf(s, district), seat);
        if (!mine) add({ type: 'settle', seat, district });
        else if (mine.kind === 'steading') {
          add({ type: 'raise', seat, district });
          add({ type: 'embank', seat, district });
        }
      }
      s.guildRow.forEach((card, slot) => {
        if (card) add({ type: 'commission', seat, slot, card });
      });
      add({ type: 'tithe', seat });
      add({ type: 'gather', seat, take: 'grain' });
      add({ type: 'gather', seat, take: 'cards' });
      break;

    case 'slide':
      for (const move of possibleSlides(s, seat)) actions.push({ type: 'slide', seat, ...move });
      add({ type: 'skip', seat });
      break;

    case 'freeLevee':
      for (const district of possibleFreeLevees(s, seat)) actions.push({ type: 'freeLevee', seat, district });
      add({ type: 'skip', seat });
      break;

    case 'parley':
      add({ type: 'ready', seat, ready: !s.ready[seat] });
      for (let to = 0; to < s.players.length; to++) {
        if (to === seat) continue;
        for (let grain = 1; grain <= player.grain; grain++) actions.push({ type: 'give', seat, to, grain });
        if (!s.config.pledges || player.seals < 1) continue;
        for (let tier = 1; tier <= TIER_COUNT; tier++) {
          actions.push({ type: 'pledge', seat, to, tier, side: 'W' }, { type: 'pledge', seat, to, tier, side: 'E' });
        }
      }
      for (const offer of s.offers) {
        if (offer.to === seat) {
          add({ type: 'answer', seat, offer: offer.id, accept: true });
          add({ type: 'answer', seat, offer: offer.id, accept: false });
        }
        if (offer.from === seat) add({ type: 'withdraw', seat, offer: offer.id });
      }
      break;

    case 'commit': {
      if (!own || s.ready[seat]) break;
      for (let tier = 1; tier <= TIER_COUNT; tier++) {
        const strengths = new Set(own.hand);
        const there = own.commit.cards[tier - 1];
        if (there) strengths.add(there.strength);
        for (const strength of strengths) {
          for (const side of ['W', 'E'] as const) {
            if (there?.strength === strength && there.side === side) continue;
            actions.push({ type: 'putCard', seat, tier, strength, side });
          }
        }
        add({ type: 'takeBack', seat, tier });
        if (own.commit.sluice !== tier) add({ type: 'sluice', seat, tier });
      }
      if (own.commit.sluice !== null) add({ type: 'sluice', seat, tier: null });
      add({ type: 'lock', seat });
      break;
    }

    case 'turnCard':
      for (let tier = s.course.length + 1; tier <= TIER_COUNT; tier++) add({ type: 'turnCard', seat, tier });
      add({ type: 'skip', seat });
      break;

    case 'discard':
      if (!own || s.ready[seat]) break;
      for (const cards of choices(own.hand, own.hand.length - s.rules.handLimit)) {
        actions.push({ type: 'discard', seat, cards });
      }
      break;
  }
  return actions;
}
