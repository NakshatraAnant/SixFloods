import {
  DISTRICT_COUNT,
  findDistrict,
  type GuildId,
  type HouseId,
  type OmenId,
  type Rules,
  RULES_1_0,
  type Side,
  TIER_COUNT,
} from '@game/data';
import {
  applyAction,
  createGame,
  emptyCommit,
  isAutomatic,
  type Action,
  type GameEvent,
  type GameSetup,
  type GameState,
  type PieceKind,
  type Seat,
} from '@game/engine';

export const NAMES = ['Mira', 'Joel', 'Asha', 'Ben', 'Tara', 'Omar', 'Lena', 'Ravi'];

/** Houses for a table where no power interferes with what is being tested. */
const QUIET: HouseId[] = ['maroun', 'ombrel', 'ishel', 'suvan', 'yalde', 'tiska', 'kesh', 'varrun'];

interface TableOptions {
  houses?: HouseId[];
  count?: number;
  powers?: boolean;
  mode?: GameSetup['mode'];
  shortWorks?: boolean;
  rules?: Rules;
  seed?: string;
  firstPlayer?: Seat;
}

/**
 * A dealt game with an empty delta, ready to be arranged by a test.
 * It follows version 1.0, which these tests describe, whatever the usual version is by now.
 */
export function table(options: TableOptions = {}): GameState {
  const houses = options.houses ?? QUIET.slice(0, options.count ?? 4);
  return createGame(
    {
      players: houses.map((house, i) => ({ name: NAMES[i] as string, house })),
      mode: options.mode,
      housePowers: options.powers,
      shortWorks: options.shortWorks,
      rules: options.rules ?? RULES_1_0,
      firstPlayer: options.firstPlayer ?? 0,
    },
    options.seed ?? 'test',
  );
}

export function build(s: GameState, seat: Seat, district: string, kind: PieceKind = 'steading'): void {
  s.board[findDistrict(district)]!.pieces.push({ owner: seat, kind });
  if (kind === 'steading') s.players[seat]!.steadings--;
  else s.players[seat]!.stilthouses--;
}

export function setSilt(s: GameState, district: string, silt: number): void {
  s.board[findDistrict(district)]!.silt = silt;
}

export function setLevee(s: GameState, district: string, seat: Seat): void {
  s.board[findDistrict(district)]!.levee = seat;
}

/** Puts the game in the middle of Works, on one player's turn. */
export function works(s: GameState, seat: Seat, options: { flood?: number; omen?: OmenId; grain?: number } = {}): GameState {
  s.phase = 'works';
  s.flood = options.flood ?? 1;
  s.omen = options.omen ?? 'wind-W';
  s.firstVoice = seat;
  s.turn = seat;
  s.turnCount = 0;
  if (options.grain !== undefined) s.players[seat]!.grain = options.grain;
  return s;
}

export function parley(s: GameState, omen: OmenId = 'wind-W', flood = 1): GameState {
  s.phase = 'parley';
  s.flood = flood;
  s.omen = omen;
  s.turn = null;
  s.ready = s.players.map(() => false);
  return s;
}

type Plan = Partial<Record<number, `${Side}${number}`>>;

/**
 * Puts the game at the top of the river with these cards committed.
 * A plan reads { 1: 'W3' }: strength 3 pointing west in tier I. Cards come out of the decks.
 */
export function river(
  s: GameState,
  plans: Record<Seat, Plan>,
  options: { omen?: OmenId; flood?: number; sluice?: Record<Seat, number>; oldBed?: string[] } = {},
): GameState {
  s.phase = 'river';
  s.flood = options.flood ?? 1;
  s.omen = options.omen ?? 'wind-W';
  s.turn = null;
  s.course = [];
  s.reveals = [];
  s.oldBed = options.oldBed ? options.oldBed.map((name, i) => findDistrict(name) - ((i + 1) * (i + 2)) / 2 + 1) : null;
  s.secret.commits = s.players.map(emptyCommit);
  for (const [seatText, plan] of Object.entries(plans)) {
    const seat = Number(seatText);
    const all = [...s.secret.hands[seat]!, ...s.secret.decks[seat]!, ...s.players[seat]!.discard];
    for (const [tier, text] of Object.entries(plan)) {
      const side = text![0] as Side;
      const strength = Number(text!.slice(1));
      const at = all.indexOf(strength);
      if (at < 0) throw new Error(`Seat ${seat} has no ${strength}.`);
      all.splice(at, 1);
      s.secret.commits[seat]!.cards[Number(tier) - 1] = { side, strength };
    }
    s.secret.hands[seat] = all.splice(0, 3).sort((a, b) => a - b);
    s.secret.decks[seat] = all;
    s.players[seat]!.discard = [];
    s.secret.commits[seat]!.sluice = options.sluice?.[seat] ?? null;
  }
  return s;
}

/** Applies an action that must be allowed. */
export function act(s: GameState, action: Action): { state: GameState; events: GameEvent[] } {
  const result = applyAction(s, action);
  if (!result.ok) throw new Error(`Refused ${JSON.stringify(action)}: ${result.reason}`);
  return result;
}

export function advance(s: GameState, times = 1): { state: GameState; events: GameEvent[] } {
  let state = s;
  const events: GameEvent[] = [];
  for (let i = 0; i < times; i++) {
    const result = act(state, { type: 'advance' });
    state = result.state;
    events.push(...result.events);
  }
  return { state, events };
}

/** Lets every automatic step run until somebody has to decide something. */
export function settleDown(s: GameState): { state: GameState; events: GameEvent[] } {
  let state = s;
  const events: GameEvent[] = [];
  while (isAutomatic(state.phase)) {
    const result = advance(state);
    state = result.state;
    events.push(...result.events);
  }
  return { state, events };
}

/** The reason an action is refused. Fails the test if it is allowed. */
export function refused(s: GameState, action: Action): string {
  const result = applyAction(s, action);
  if (result.ok) throw new Error(`Expected a refusal of ${JSON.stringify(action)}.`);
  return result.reason;
}

export function giveGuild(s: GameState, seat: Seat, ...cards: GuildId[]): void {
  s.players[seat]!.guild.push(...cards);
}

/** Every Current card a seat owns, wherever it is. */
export function currentCards(s: GameState, seat: Seat): number[] {
  return [
    ...s.secret.hands[seat]!,
    ...s.secret.decks[seat]!,
    ...s.players[seat]!.discard,
    ...s.secret.commits[seat]!.cards.flatMap((card) => (card ? [card.strength] : [])),
  ];
}

/** Deep equality for plain JSON. Much quicker than `toEqual`, which is only needed to print a difference. */
export function same(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  const keys = Object.keys(a);
  if (keys.length !== Object.keys(b).length) return false;
  for (const key of keys) {
    if (!(key in b) || !same((a as Record<string, unknown>)[key], (b as Record<string, unknown>)[key])) return false;
  }
  return true;
}

export const ALL_DISTRICTS = Array.from({ length: DISTRICT_COUNT }, (_, d) => d);
export const ALL_TIERS = Array.from({ length: TIER_COUNT }, (_, i) => i + 1);
export { findDistrict };
