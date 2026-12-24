import type { DistrictId, GuildId } from '@game/data';
import {
  type Action,
  commissionCost,
  legalInView,
  nextFraction,
  nextInt,
  type PlayerView,
  pieceIn,
  type RngState,
  settleCost,
  slotLimit,
} from '@game/engine';
import { error } from './commit.ts';
import { at, crowdPush } from './lattice.ts';
import {
  actionsLeftNow,
  cardWorth,
  guildWorth,
  leveeWorth,
  lookAhead,
  type Outlook,
  settleWorth,
  steadingWorth,
  stilthouseWorth,
} from './outlook.ts';
import { readTable } from './stakes.ts';
import type { Skill, Temperament } from './styles.ts';

function outlookFor(view: PlayerView, skill: Skill): Outlook {
  if (!skill.readsRiver) return lookAhead(view, null, skill.horizon);
  const { wants, standing, swing } = readTable(view);
  // Rivals' plans are less certain before they have finished building.
  const crowd = crowdPush(view, wants, view.viewer ?? 0, standing, swing).map((push) => push * 0.6);
  return lookAhead(view, crowd, skill.horizon);
}

/** Points an action should bring, less the grain it costs. */
function actionValue(view: PlayerView, outlook: Outlook, action: Action, t: Temperament): number {
  const r = view.rules;
  const grain = outlook.grainWorth;
  switch (action.type) {
    case 'place':
      return settleWorth(view, outlook, action.district, t);
    case 'settle':
      return settleWorth(view, outlook, action.district, t) - settleCost(view, action.seat, action.district) * grain;
    case 'raise': {
      const levee = view.board[action.district]?.levee !== null;
      const gain = stilthouseWorth(view, outlook, action.district, t) - steadingWorth(view, outlook, action.district, t, levee);
      return gain - r.raiseCost * grain;
    }
    case 'embank':
      return leveeWorth(view, outlook, action.district, t) - r.embankCost * grain;
    case 'commission':
      return t.guild * guildWorth(view, outlook, action.card, t) - commissionCost(view, action.card) * grain;
    case 'tithe':
      return r.tithePoints - r.titheCost * grain;
    case 'gather':
      return action.take === 'grain' ? r.gatherGrain * grain * t.grain : r.gatherCards * cardWorth(view);
    case 'slide': {
      const levee = (d: number) => view.board[d]?.levee !== null;
      return (
        steadingWorth(view, outlook, action.to, t, levee(action.to)) - steadingWorth(view, outlook, action.from, t, levee(action.from))
      );
    }
    case 'freeLevee':
      return leveeWorth(view, outlook, action.district, t);
    case 'skip':
      return 0.1;
    default:
      return 0;
  }
}

// ---------------------------------------------------------------- Hard: this action and the next

/** Something to do with an action and some grain. */
interface Wish {
  type: Action['type'];
  /** A district, or a guild card. */
  target: DistrictId | GuildId | null;
  cost: number;
  /** Points it should bring, its grain already paid for. */
  value: number;
}

/** How much of a steading's promise as a stilthouse to count now. There is rarely time and grain to raise them all. */
const PROMISE = 0.6;
/** An action in the next flood is less certain than one in this. */
const LATER = 0.8;

/** A steading is also the start of a stilthouse, if it lasts until there is time and grain to raise it. */
function steadingWithPlans(view: PlayerView, outlook: Outlook, d: DistrictId, t: Temperament, levee: boolean): number {
  const plain = steadingWorth(view, outlook, d, t, levee);
  const player = view.players[view.viewer ?? 0];
  const now = outlook.floods[0];
  if (!player || player.stilthouses < 1 || !now || outlook.floods.length < 2) return plain;
  const dry = levee ? 1 : 1 - at(now.flooded, d);
  const raised = stilthouseWorth(view, outlook, d, t, 1) - steadingWorth(view, outlook, d, t, levee, 1);
  return plain + PROMISE * dry * Math.max(0, raised - view.rules.raiseCost * outlook.grainWorth - outlook.actionWorth);
}

/** What raising a steading here adds to keeping it as it is. */
function raiseWish(view: PlayerView, outlook: Outlook, d: DistrictId, t: Temperament, from = 0): Wish {
  const levee = view.board[d]?.levee !== null;
  const cost = view.rules.raiseCost;
  const kept = from === 0 ? steadingWithPlans(view, outlook, d, t, levee) : steadingWorth(view, outlook, d, t, levee, from);
  const lasts = from === 0 || levee ? 1 : 1 - at(outlook.floods[0]?.flooded ?? [], d);
  return { type: 'raise', target: d, cost, value: lasts * (stilthouseWorth(view, outlook, d, t, from) - kept) - cost * outlook.grainWorth };
}

/** Everything this player could wish to do soon, whether or not it can be paid for yet. */
function wishesOf(view: PlayerView, outlook: Outlook, t: Temperament, from: number): Wish[] {
  const seat = view.viewer ?? 0;
  const player = view.players[seat]!;
  const grain = outlook.grainWorth;
  const wishes: Wish[] = [{ type: 'gather', target: null, cost: 0, value: view.rules.gatherGrain * grain }];
  view.board.forEach((place, d) => {
    const mine = pieceIn(place, seat);
    if (mine?.kind === 'steading' && player.stilthouses > 0) wishes.push(raiseWish(view, outlook, d, t, from));
    if (!mine && player.steadings > 0 && place.pieces.length < slotLimit(view)) {
      const cost = settleCost(view, seat, d);
      wishes.push({ type: 'settle', target: d, cost, value: steadingWithPlans(view, outlook, d, t, place.levee !== null) - cost * grain });
    }
  });
  for (const card of view.guildRow) {
    if (!card) continue;
    const cost = commissionCost(view, card);
    wishes.push({ type: 'commission', target: card, cost, value: t.guild * guildWorth(view, outlook, card, t) - cost * grain });
  }
  return wishes;
}

/** Grain to expect before the next flood's Works. */
function incomeBefore(view: PlayerView, outlook: Outlook): number {
  const seat = view.viewer ?? 0;
  let income = view.rules.incomeGrain;
  view.board.forEach((place, d) => {
    if (pieceIn(place, seat)) income += at(outlook.floods[0]?.beside ?? [], d) * (view.rules.besideGrain + place.silt);
  });
  return income;
}

/** Points this action should bring together with the best one it leaves time and grain for. */
function planAhead(view: PlayerView, outlook: Outlook, t: Temperament): (action: Action) => number {
  const seat = view.viewer ?? 0;
  const held = view.players[seat]?.grain ?? 0;
  const soon = actionsLeftNow(view) > 1;
  const lastChance = !soon && outlook.floods.length < 2;
  const from = soon ? 0 : 1;
  const wishes = lastChance ? [] : wishesOf(view, outlook, t, from).sort((a, b) => b.value - a.value);
  const income = soon ? 0 : incomeBefore(view, outlook);
  return (action) => {
    let value: number;
    let cost = 0;
    let target: Wish['target'] = null;
    let then: Wish | null = null;
    switch (action.type) {
      case 'settle': {
        target = action.district;
        cost = settleCost(view, seat, target);
        value = steadingWithPlans(view, outlook, target, t, view.board[target]?.levee !== null) - cost * outlook.grainWorth;
        if ((view.players[seat]?.stilthouses ?? 0) > 0) then = raiseWish(view, outlook, target, t, from);
        break;
      }
      case 'raise': {
        target = action.district;
        const wish = raiseWish(view, outlook, target, t);
        cost = wish.cost;
        value = wish.value;
        break;
      }
      case 'embank':
        target = action.district;
        cost = view.rules.embankCost;
        value = actionValue(view, outlook, action, t);
        break;
      case 'commission':
        target = action.card;
        cost = commissionCost(view, action.card);
        value = actionValue(view, outlook, action, t);
        break;
      case 'tithe':
        cost = view.rules.titheCost;
        value = actionValue(view, outlook, action, t);
        break;
      case 'gather':
        cost = action.take === 'grain' ? -view.rules.gatherGrain : 0;
        value = actionValue(view, outlook, action, t);
        break;
      default:
        return actionValue(view, outlook, action, t);
    }
    if (lastChance) return value;
    const left = held - cost + income;
    let next =
      wishes.find((wish) => wish.cost <= left && !(wish.type === action.type && wish.target === target && target !== null))?.value ?? 0;
    if (then && then.cost <= left) next = Math.max(next, then.value);
    return value + (soon ? 1 : LATER) * Math.max(0, next);
  };
}

/** Picks the most promising action, misjudging a little or a lot depending on the difficulty. */
export function chooseAction(view: PlayerView, t: Temperament, skill: Skill, rng: RngState): Action | null {
  const actions = legalInView(view);
  if (actions.length <= 1) return actions[0] ?? null;
  if (nextFraction(rng) < skill.blunder) return actions[nextInt(rng, actions.length)] ?? null;
  const outlook = outlookFor(view, skill);
  const worth =
    skill.plansAhead && view.phase === 'works' ? planAhead(view, outlook, t) : (action: Action) => actionValue(view, outlook, action, t);
  let best: Action | null = null;
  let most = Number.NEGATIVE_INFINITY;
  for (const action of actions) {
    const value = worth(action) + error(rng, skill.worksError);
    if (value > most) {
      most = value;
      best = action;
    }
  }
  return best;
}
