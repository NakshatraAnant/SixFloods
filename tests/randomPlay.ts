import { DISTRICT_COUNT, mirrorDistrict, mirrorOmen, mirrorProphecy, TIER_COUNT, tierWidth, type Side } from '@game/data';
import {
  createGame,
  isAutomatic,
  legalActions,
  nextFraction,
  nextInt,
  seedRng,
  shuffle,
  waitingFor,
  whyNot,
  type Action,
  type Bundle,
  type CommittedCard,
  type GameSetup,
  type GameState,
  type RngState,
} from '@game/engine';
import { NAMES } from './helpers.ts';

/** A random setup: any mode, powers on or off, Short Works on or off. */
export function randomSetup(count: number, rng: RngState): GameSetup {
  return {
    players: Array.from({ length: count }, (_, i) => ({ name: NAMES[i] as string })),
    mode: nextInt(rng, 5) === 0 ? 'first-flood' : 'full',
    housePowers: nextInt(rng, 5) !== 0,
    shortWorks: nextInt(rng, 3) === 0 ? nextInt(rng, 2) === 0 : undefined,
  };
}

export function randomGame(count: number, seed: string): { state: GameState; rng: RngState } {
  const rng = seedRng(`play-${seed}`);
  return { state: createGame(randomSetup(count, rng), seed), rng };
}

function randomBundle(s: GameState, seat: number, rng: RngState): Bundle {
  const grain = nextInt(rng, Math.min(3, s.players[seat]!.grain) + 1);
  const pledge =
    s.config.pledges && nextInt(rng, 2) === 0 ? { tier: 1 + nextInt(rng, TIER_COUNT), side: (nextInt(rng, 2) ? 'W' : 'E') as Side } : null;
  return { grain, pledge };
}

/** A random allowed action for whoever the game is waiting for. */
export function randomAction(s: GameState, rng: RngState): Action {
  if (isAutomatic(s.phase)) return { type: 'advance' };
  const waiting = waitingFor(s);
  if (waiting.length === 0) throw new Error(`Nobody can act in ${s.phase}.`);
  const seat = waiting[nextInt(rng, waiting.length)] as number;

  if (s.phase === 'parley') {
    const roll = nextFraction(rng);
    const done: Action = { type: 'ready', seat, ready: true };
    if (roll < 0.45 && whyNot(s, done) === null) return done;
    if (roll < 0.55) {
      const to = (seat + 1 + nextInt(rng, s.players.length - 1)) % s.players.length;
      const offer: Action = { type: 'offer', seat, to, give: randomBundle(s, seat, rng), ask: randomBundle(s, to, rng) };
      if (whyNot(s, offer) === null) return offer;
    }
    if (roll < 0.57) return { type: 'endParley' };
  }
  if (s.phase === 'commit' && nextInt(rng, 2) === 0) {
    const hand = shuffle(rng, [...s.secret.hands[seat]!, ...s.secret.commits[seat]!.cards.flatMap((c) => (c ? [c.strength] : []))]);
    const cards = Array.from({ length: TIER_COUNT }, (): CommittedCard | null => {
      const strength = nextInt(rng, 4) === 0 ? undefined : hand.pop();
      return strength === undefined ? null : { strength, side: nextInt(rng, 2) ? 'W' : 'E' };
    });
    const used = cards.flatMap((card, i) => (card ? [i + 1] : []));
    const kesh = s.config.housePowers && s.players[seat]!.house === 'kesh';
    return { type: 'commit', seat, cards, sluice: kesh && used.length > 0 ? used[nextInt(rng, used.length)]! : null };
  }
  const actions = legalActions(s, seat);
  if (actions.length === 0) throw new Error(`Seat ${seat} is stuck in ${s.phase}.`);
  return actions[nextInt(rng, actions.length)] as Action;
}

// ---------------------------------------------------------------- Looking at the delta in a mirror

const flip = (side: Side): Side => (side === 'W' ? 'E' : 'W');
const flipCourse = (course: number[]) => course.map((position, i) => tierWidth(i + 1) - 1 - position);
const flipBundle = (bundle: Bundle): Bundle => ({
  grain: bundle.grain,
  pledge: bundle.pledge && { tier: bundle.pledge.tier, side: flip(bundle.pledge.side) },
});

export function mirrorAction(action: Action): Action {
  switch (action.type) {
    case 'place':
    case 'settle':
    case 'raise':
    case 'embank':
    case 'freeLevee':
      return { ...action, district: mirrorDistrict(action.district) };
    case 'slide':
      return { ...action, from: mirrorDistrict(action.from), to: mirrorDistrict(action.to) };
    case 'offer':
      return { ...action, give: flipBundle(action.give), ask: flipBundle(action.ask) };
    case 'pledge':
    case 'putCard':
      return { ...action, side: flip(action.side) };
    case 'commit':
      return { ...action, cards: action.cards.map((card) => card && { ...card, side: flip(card.side) }) };
    default:
      return action;
  }
}

/** Swaps west and east everywhere. The reveals are compared separately, by their totals. */
export function mirrorState(s: GameState): GameState {
  const board = Array.from({ length: DISTRICT_COUNT }, (_, d) => s.board[mirrorDistrict(d)]!);
  return {
    ...s,
    board,
    omen: s.omen && mirrorOmen(s.omen),
    pastOmens: s.pastOmens.map(mirrorOmen),
    oldBed: s.oldBed && flipCourse(s.oldBed),
    course: flipCourse(s.course),
    courses: s.courses.map(flipCourse),
    reveals: [],
    offers: s.offers.map((offer) => ({ ...offer, give: flipBundle(offer.give), ask: flipBundle(offer.ask) })),
    pledges: s.pledges.map((pledge) => ({ ...pledge, side: flip(pledge.side) })),
    slid: s.slid.map(mirrorDistrict),
    result: s.result && { ...s.result, prophecies: s.result.prophecies.map((cards) => cards.map(mirrorProphecy)) },
    secret: {
      ...s.secret,
      commits: s.secret.commits.map((commit) => ({
        ...commit,
        cards: commit.cards.map((card) => card && { ...card, side: flip(card.side) }),
      })),
      prophecies: s.secret.prophecies.map((cards) => cards.map(mirrorProphecy)),
      omens: s.secret.omens.map(mirrorOmen),
    },
  };
}

/** Rearranges everything one seat is not allowed to know, keeping only what it may count. */
export function scramble(s: GameState, viewer: number, rng: RngState): GameState {
  const copy = structuredClone(s);
  copy.rules = s.rules;
  const { secret } = copy;
  secret.rng = seedRng(nextInt(rng, 1e9));
  const anyCard = () => 1 + nextInt(rng, 5);
  secret.hands = secret.hands.map((hand, seat) => (seat === viewer ? hand : hand.map(anyCard)));
  secret.decks = secret.decks.map((deck) => deck.map(anyCard));
  secret.commits = secret.commits.map((commit, seat) =>
    seat === viewer
      ? commit
      : { sluice: commit.sluice, cards: commit.cards.map((card) => card && { strength: anyCard(), side: nextInt(rng, 2) ? 'W' : 'E' }) },
  );
  const pool = Array.from({ length: 6 }, (_, i) => `mouth-${i}` as const);
  secret.prophecies = secret.prophecies.map((cards, seat) => (seat === viewer ? cards : cards.map(() => pool[nextInt(rng, 6)]!)));
  secret.omens = secret.omens.map(() => (nextInt(rng, 2) ? 'dryBed-W' : 'heavyWater-E'));
  secret.guildDeck = shuffle(rng, secret.guildDeck);
  return copy;
}
