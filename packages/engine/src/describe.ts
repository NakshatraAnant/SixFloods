import { capital, count, districtName, GUILD, HOUSES, listOf, OMENS, SIDE_NAMES, tierName, type Rules, type Side } from '@game/data';
import type { Bundle, GameEvent, PushPart, PushSide, Seat, TierReveal } from './types.ts';

/** What the sentences need to know about the game. */
export interface Telling {
  names: string[];
  rules: Rules;
  /** Sentences about this seat say "you". */
  you?: Seat | null;
}

function who(t: Telling, seat: Seat): string {
  return seat === t.you ? 'You' : (t.names[seat] ?? 'Someone');
}

function whom(t: Telling, seat: Seat): string {
  return seat === t.you ? 'you' : (t.names[seat] ?? 'someone');
}

/** "You take" or "Asha takes". */
const price = (cost: number) => (cost === 0 ? 'for free' : `for ${cost} grain`);

function does(t: Telling, seat: Seat, verb: string, verbs = `${verb}s`): string {
  return `${who(t, seat)} ${seat === t.you ? verb : verbs}`;
}

function their(t: Telling, seat: Seat): string {
  return seat === t.you ? 'your' : 'their';
}

export function describePart(part: PushPart, t: Telling): string {
  switch (part.kind) {
    case 'card':
      return `${who(t, part.seat)} ${part.strength}${part.sluice ? ` + Sluice ${part.sluice}` : ''}`;
    case 'oldBed':
      return `old bed ${part.strength}`;
    case 'levee':
      return `levee in ${districtName(part.district)} ${part.strength}`;
  }
}

function describeSide(side: PushSide, t: Telling): string {
  const parts = side.parts.map((part) => describePart(part, t));
  return parts.length > 0 ? `${side.total} (${parts.join(', ')})` : String(side.total);
}

/** "West 3 (Asha 1, old bed 2) / East 7 (Mira 5 + Sluice 2)" */
export function describeTotals(reveal: TierReveal, t: Telling): string {
  return `West ${describeSide(reveal.west, t)} / East ${describeSide(reveal.east, t)}`;
}

/** Why the river went where it did, as a sentence or two. */
export function describeReason(reveal: TierReveal): string {
  const to = districtName(reveal.side === 'W' ? reveal.west.district : reveal.east.district);
  const direction = SIDE_NAMES[reveal.side];
  switch (reveal.decidedBy) {
    case 'strength':
      return `${capital(direction)} is stronger, so the river runs ${direction} to ${to}.`;
    case 'oldBed':
      return `A tie. The river follows its old bed ${direction} to ${to}.`;
    case 'wind':
      return `A tie, and no old bed here. The ${direction} wind takes the river to ${to}.`;
  }
}

/** The full answer to "Why did the river go there?" */
export function explainReveal(reveal: TierReveal, t: Telling): string {
  return `${describeTotals(reveal, t)}. ${describeReason(reveal)}`;
}

export function describeBundle(bundle: Bundle): string {
  const parts: string[] = [];
  if (bundle.grain > 0) parts.push(`${bundle.grain} grain`);
  if (bundle.pledge) parts.push(`a pledge to push ${tierName(bundle.pledge.tier)} ${SIDE_NAMES[bundle.pledge.side]}`);
  return parts.length > 0 ? listOf(parts) : 'nothing';
}

const pointed = (side: Side | null) => (side ? `pointed ${SIDE_NAMES[side]}` : 'was not there');

/** One log line for an event, or null for events that need no line of their own. */
export function describeEvent(event: GameEvent, t: Telling): string | null {
  switch (event.type) {
    case 'gameStarted':
      return `${does(t, event.firstPlayer, 'place')} first.`;
    case 'placed':
      return `${does(t, event.seat, 'place')} an opening steading in ${districtName(event.district)}.`;
    case 'floodBegan': {
      const omen = OMENS[event.omen];
      const wind = omen.kind === 'wind' ? '' : ` The wind is ${SIDE_NAMES[omen.wind]}.`;
      return `Flood ${event.flood}${event.lastFlood ? ', the last' : ''}. The omen is ${omen.name}.${wind} ${omen.text(t.rules)}`;
    }
    case 'grain':
      return describeGrain(event, t);
    case 'drew': {
      if (event.amount === 0) return `${does(t, event.seat, 'have', 'has')} no Current cards left to draw.`;
      const cards = event.cards ? `: ${event.cards.join(', ')}` : '';
      return `${does(t, event.seat, 'draw')} ${count(event.amount, 'Current card')}${cards}.`;
    }
    case 'reshuffled':
      return `${does(t, event.seat, 'shuffle')} ${their(t, event.seat)} ${count(event.amount, 'discard')} into a new deck.`;
    case 'firstVoice':
      return event.tied.length > 1
        ? `${does(t, event.seat, 'get')} First Voice, sitting nearest clockwise among those tied for fewest points.`
        : `${does(t, event.seat, 'get')} First Voice with the fewest points.`;
    case 'settled':
      return `${does(t, event.seat, 'settle')} in ${districtName(event.district)} ${price(event.cost)}.`;
    case 'raised':
      return `${does(t, event.seat, 'raise')} a stilthouse in ${districtName(event.district)} for ${event.cost} grain.`;
    case 'embanked':
      return event.free
        ? `${does(t, event.seat, 'place')} a free levee in ${districtName(event.district)}.`
        : `${does(t, event.seat, 'build')} a levee in ${districtName(event.district)} for ${event.cost} grain.`;
    case 'commissioned':
      return `${does(t, event.seat, 'commission')} ${GUILD[event.card].name} ${price(event.cost)}.`;
    case 'tithed':
      return `${does(t, event.seat, 'tithe')} ${event.cost} grain and ${event.seat === t.you ? 'score' : 'scores'} ${event.points}.`;
    case 'slid':
      return `${does(t, event.seat, 'slide')} a steading from ${districtName(event.from)} to ${districtName(event.to)}.`;
    case 'skipped': {
      const what = { slide: 'to slide a steading', freeLevee: 'to place a free levee', turnCard: 'to turn a card' }[event.what];
      return `${does(t, event.seat, 'choose')} not ${what}.`;
    }
    case 'parleyBegan':
      return 'Parley. Talk, trade grain and make promises.';
    case 'gave':
      return `${does(t, event.seat, 'give')} ${whom(t, event.to)} ${event.grain} grain.`;
    case 'offered': {
      const { from, to, give, ask } = event.offer;
      return `${does(t, from, 'offer')} ${whom(t, to)} ${describeBundle(give)} for ${describeBundle(ask)}.`;
    }
    case 'offerClosed': {
      const { from, to } = event.offer;
      const offer = `${from === t.you ? 'your' : `${t.names[from]}'s`} offer`;
      if (event.how === 'accepted') return `${does(t, to, 'accept')} ${offer}.`;
      if (event.how === 'declined') return `${does(t, to, 'decline')} ${offer}.`;
      if (event.how === 'withdrawn') return `${does(t, from, 'withdraw')} an offer to ${whom(t, to)}.`;
      return `${capital(offer)} to ${whom(t, to)} lapses.`;
    }
    case 'pledged': {
      const { from, to, tier, side } = event.pledge;
      return `${does(t, from, 'give')} ${whom(t, to)} a seal and ${from === t.you ? 'pledge' : 'pledges'} to push ${tierName(tier)} ${SIDE_NAMES[side]}.`;
    }
    case 'parleyEnded':
      return 'Parley is over.';
    case 'drafted':
      return null;
    case 'locked':
      return `${does(t, event.seat, 'lock')} in ${their(t, event.seat)} cards.`;
    case 'allLocked':
      return 'Everyone has committed. The river runs.';
    case 'tierResolved': {
      const text = explainReveal(event.reveal, t);
      return `${capital(tierName(event.reveal.tier))}: ${text}`;
    }
    case 'pledgeJudged': {
      const { from, to, tier, side, status } = event.pledge;
      if (status === 'kept') return `${does(t, from, 'keep')} the pledge to ${whom(t, to)} in ${tierName(tier)}. The seal comes back.`;
      return `${does(t, from, 'break')} the pledge to ${whom(t, to)}: the card in ${tierName(tier)} ${pointed(event.shown)}, not ${SIDE_NAMES[side]}. ${does(t, to, 'keep')} the seal.`;
    }
    case 'cardTurned':
      return `${does(t, event.seat, 'turn')} round ${their(t, event.seat)} card in ${tierName(event.tier)}.`;
    case 'stilthouseScored': {
      const extra = [
        event.silt > 0 ? `silt ${event.silt}` : '',
        event.highStilts > 0 ? `High Stilts ${event.highStilts}` : '',
        event.drumTowers > 0 ? `Drum Tower ${event.drumTowers}` : '',
      ].filter(Boolean);
      const why = extra.length > 0 ? ` (${t.rules.stilthousePoints} + ${extra.join(' + ')})` : '';
      return `${possessive(t, event.seat)} stilthouse in ${districtName(event.district)} rides the flood and scores ${event.points}${why}.`;
    }
    case 'leveeTook': {
      const saved =
        event.saved.length > 0 ? ` It saves ${count(event.saved.length, 'steading')}: ${listOf(event.saved.map((s) => whom(t, s)))}.` : '';
      const points = event.points > 0 ? ` ${does(t, event.seat, 'score')} ${event.points}.` : '';
      return `The levee in ${districtName(event.district)} takes the flood and is gone.${saved}${points}`;
    }
    case 'steadingLost':
      return `The flood takes ${event.seat === t.you ? 'your' : `${t.names[event.seat]}'s`} steading in ${districtName(event.district)}. ${does(t, event.seat, 'score')} ${event.points}.`;
    case 'silted':
      return `Silt in ${districtName(event.district)} rises from ${event.from} to ${event.to}.`;
    case 'discarded':
      return `${does(t, event.seat, 'discard')} down to ${t.rules.handLimit} cards: ${event.cards.join(', ')}.`;
    case 'finalPoints':
      return `${does(t, event.seat, 'score')} ${event.points} for ${FINAL_REASONS[event.source] ?? event.source}.`;
    case 'gameOver': {
      const names = event.result.winners.map((seat) => who(t, seat));
      if (names.length > 1) return `${listOf(names)} share the victory.`;
      const how =
        event.result.decidedBy === 'grain'
          ? ' on a tie-break, with more grain left'
          : event.result.decidedBy === 'pieces'
            ? ' on a tie-break, with more pieces on the delta'
            : '';
      return `${does(t, event.result.winners[0] ?? 0, 'win')}${how}.`;
    }
  }
}

const FINAL_REASONS: Partial<Record<string, string>> = {
  siltSteadings: 'silt under steadings',
  siltStilthouses: 'silt under stilthouses',
  prophecies: 'prophecies',
  guild: 'guild cards',
  seals: "rivals' broken pledges",
  grain: 'grain left over',
};

function possessive(t: Telling, seat: Seat): string {
  return seat === t.you ? 'Your' : `${t.names[seat]}'s`;
}

function describeGrain(event: Extract<GameEvent, { type: 'grain' }>, t: Telling): string {
  const takes = `${does(t, event.seat, 'take')} ${event.amount} grain`;
  switch (event.source) {
    case 'flood':
      return `${takes}.`;
    case 'earlyRains':
      return `${takes} from the Early Rains.`;
    case 'relief':
      return `${takes} in relief for being behind.`;
    case 'gather':
      return `${takes} by gathering.`;
    case 'beside':
      return `${takes} beside the river in ${districtName(event.district ?? 0)}.`;
    case 'granaryLease':
      return `${takes} from Granary Lease.`;
    case 'siltRights':
      return `${takes} from Silt Rights.`;
    case 'ombrel':
      return `${takes} from ${HOUSES.ombrel.name}'s granaries.`;
  }
}
