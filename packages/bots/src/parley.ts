import { TIER_COUNT, type Side } from '@game/data';
import { nextFraction, whyNotInView, type Action, type Bundle, type Offer, type PlayerView, type RngState, type Seat } from '@game/engine';
import { error } from './commit.ts';
import { grainWorth } from './outlook.ts';
import { cardGain, readTable, stakesOf, type Stakes } from './stakes.ts';
import { TYPICAL, type Skill, type Temperament } from './styles.ts';

/** The push a typical pledged card brings. */
const PLEDGED_STRENGTH = 2.4;
/** How often a pledge is expected to be kept. */
const TRUST = 0.8;

/** What a rival's pledge is worth to receive: the push if it is kept, the seal if it is not. */
function worthOfPledge(view: PlayerView, stakes: Stakes, tier: number, side: Side): number {
  return TRUST * cardGain(stakes, tier, side, PLEDGED_STRENGTH) + (1 - TRUST) * view.rules.sealPoints * 0.5;
}

/** What giving a pledge costs: next to nothing when it is where you meant to push anyway. */
function costOfPledge(stakes: Stakes, tier: number, side: Side): number {
  return Math.max(0, -1.6 * cardGain(stakes, tier, side, PLEDGED_STRENGTH)) + 0.2;
}

function bundleWorth(view: PlayerView, stakes: Stakes, bundle: Bundle, grain: number): number {
  return bundle.grain * grain + (bundle.pledge ? worthOfPledge(view, stakes, bundle.pledge.tier, bundle.pledge.side) : 0);
}

function bundleCost(stakes: Stakes, bundle: Bundle, grain: number): number {
  return bundle.grain * grain + (bundle.pledge ? costOfPledge(stakes, bundle.pledge.tier, bundle.pledge.side) : 0);
}

/** A seat well in front gets fewer favours. */
function reluctance(view: PlayerView, rival: Seat, t: Temperament): number {
  const lead = (view.players[rival]?.points ?? 0) - (view.players[view.viewer ?? 0]?.points ?? 0);
  return lead > 5 ? 0.3 + t.spite * 0.4 : 0.1;
}

export function answerOffer(view: PlayerView, offer: Offer, t: Temperament, skill: Skill, rng: RngState): Action {
  const seat = view.viewer ?? 0;
  const table = readTable(view);
  const stakes = stakesOf(view, seat, t, table);
  const grain = grainWorth(view, seat);
  const gain = bundleWorth(view, stakes, offer.give, grain) - bundleCost(stakes, offer.ask, grain);
  const accept =
    whyNotInView(view, { type: 'answer', seat, offer: offer.id, accept: true }) === null &&
    gain + error(rng, skill.stakeError / 4) > reluctance(view, offer.from, t);
  return { type: 'answer', seat, offer: offer.id, accept };
}

/** Looks for a deal both sides should like: a pledge where this seat needs one, paid in grain or in kind. */
export function proposeDeal(view: PlayerView, t: Temperament, rng: RngState): Action | null {
  const seat = view.viewer ?? 0;
  const me = view.players[seat];
  if (!me || !view.config.pledges) return null;
  const table = readTable(view);
  const stakes = stakesOf(view, seat, t, table);
  const grain = grainWorth(view, seat);
  let best: Action | null = null;
  let most = 0.3;
  for (let to = 0; to < view.players.length; to++) {
    const rival = view.players[to];
    if (to === seat || !rival || rival.seals < 1) continue;
    const theirs = stakesOf(view, to, TYPICAL, table);
    for (let tier = 1; tier <= TIER_COUNT; tier++) {
      const side: Side = (stakes.preference[tier - 1] ?? 0) >= 0 ? 'E' : 'W';
      const ask: Bundle = { grain: 0, pledge: { tier, side } };
      const gain = bundleWorth(view, stakes, ask, grain);
      const price = bundleCost(theirs, ask, grain);
      const offers: Bundle[] = [];
      for (let pay = 1; pay <= Math.min(2, me.grain); pay++) offers.push({ grain: pay, pledge: null });
      if (me.seals > 0) {
        for (let back = 1; back <= TIER_COUNT; back++) {
          if (back === tier) continue;
          const wanted: Side = (theirs.preference[back - 1] ?? 0) >= 0 ? 'E' : 'W';
          offers.push({ grain: 0, pledge: { tier: back, side: wanted } });
        }
      }
      for (const give of offers) {
        if (bundleWorth(view, theirs, give, grain) - price < 0.3) continue;
        const net = gain - bundleCost(stakes, give, grain) - reluctance(view, to, t) + error(rng, 0.1);
        if (net > most) {
          most = net;
          best = { type: 'offer', seat, to, give, ask };
        }
      }
    }
  }
  return best;
}

export function wantsToDeal(t: Temperament, rng: RngState): boolean {
  return nextFraction(rng) < t.dealing;
}
