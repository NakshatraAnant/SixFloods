import type { DistrictId, GuildId, HouseId, OmenId, ProphecyId, Rules, ScoreSource, Side } from '@game/data';
import type { RngState } from './rng.ts';

/** Seats are numbered from 0, clockwise. */
export type Seat = number;

export type PieceKind = 'steading' | 'stilthouse';

export interface Piece {
  owner: Seat;
  kind: PieceKind;
}

export interface District {
  silt: number;
  /** The seat that built the levee, or null. */
  levee: Seat | null;
  pieces: Piece[];
}

export type GameMode = 'full' | 'first-flood';

/** What the host chooses. Anything left out takes the usual value. */
export interface GameSetup {
  players: { name: string; house?: HouseId }[];
  mode?: GameMode;
  housePowers?: boolean;
  shortWorks?: boolean;
  rules?: Rules;
  /** Used by the tutorial and tests. Otherwise the first player is random. */
  firstPlayer?: Seat;
}

export interface GameConfig {
  mode: GameMode;
  floods: number;
  housePowers: boolean;
  shortWorks: boolean;
  worksRounds: number;
  guildCards: boolean;
  prophecies: boolean;
  pledges: boolean;
}

/** `omen`, `river`, `beside`, `under`, `silt` and `scoring` need no decision: send `advance`. */
export type Phase =
  | 'setup'
  | 'omen'
  | 'works'
  | 'slide'
  | 'freeLevee'
  | 'parley'
  | 'commit'
  | 'river'
  | 'turnCard'
  | 'beside'
  | 'under'
  | 'silt'
  | 'discard'
  | 'scoring'
  | 'finished';

export type Sources = Record<ScoreSource, number>;

export interface Player {
  name: string;
  house: HouseId;
  grain: number;
  points: number;
  /** Where the points came from. Always adds up to `points`. */
  sources: Sources;
  /** Pieces still in supply. */
  steadings: number;
  stilthouses: number;
  /** The player's own seals not currently pledged or lost. */
  seals: number;
  /** Rival seals kept after broken pledges, by the seat that broke them. */
  heldSeals: Seat[];
  /** Permanent guild cards. */
  guild: GuildId[];
  springTides: number;
  discard: number[];
  settlesThisFlood: number;
  tithesThisFlood: number;
}

export interface CommittedCard {
  strength: number;
  side: Side;
}

export interface Commit {
  /** One entry for each tier, I to V. */
  cards: (CommittedCard | null)[];
  /** The tier (1 to 5) of the card under Kesh's Sluice marker. */
  sluice: number | null;
}

export interface Pledge {
  id: number;
  from: Seat;
  to: Seat;
  tier: number;
  side: Side;
  status: 'open' | 'kept' | 'broken';
}

export interface PledgeTerms {
  tier: number;
  side: Side;
}

/** One side of a two-sided offer. */
export interface Bundle {
  grain: number;
  pledge: PledgeTerms | null;
}

export interface Offer {
  id: number;
  from: Seat;
  to: Seat;
  give: Bundle;
  ask: Bundle;
}

export type PushPart =
  | { kind: 'card'; seat: Seat; strength: number; sluice: number }
  | { kind: 'oldBed'; strength: number }
  | { kind: 'levee'; seat: Seat; district: DistrictId; strength: number };

export interface PushSide {
  district: DistrictId;
  total: number;
  parts: PushPart[];
}

/** Everything needed to explain why the river went where it went at one tier. */
export interface TierReveal {
  flood: number;
  tier: number;
  west: PushSide;
  east: PushSide;
  side: Side;
  /** The river's new position in this tier. */
  position: number;
  decidedBy: 'strength' | 'oldBed' | 'wind';
  oldBedSide: Side | null;
  wind: Side;
  spent: Seat[];
  kept: Seat[];
}

export interface GameResult {
  winners: Seat[];
  /** How the winner was found. */
  decidedBy: 'points' | 'grain' | 'pieces' | 'shared';
  /** Seats from first to last. Seats that share a place are next to each other. */
  ranking: { seat: Seat; place: number }[];
  prophecies: ProphecyId[][];
}

/** Everything anyone at the table may see. */
export interface PublicState {
  rules: Rules;
  config: GameConfig;
  phase: Phase;
  /** 0 while opening steadings are placed. */
  flood: number;
  board: District[];
  players: Player[];
  firstVoice: Seat;
  /** The one player who must act, or null when nobody or several people must. */
  turn: Seat | null;
  /** Actions taken so far in setup or in this flood's Works. */
  turnCount: number;
  omen: OmenId | null;
  pastOmens: OmenId[];
  /** Positions of last flood's course in tiers I to V. */
  oldBed: number[] | null;
  /** Positions of this flood's course so far. */
  course: number[];
  reveals: TierReveal[];
  courses: number[][];
  /** Parley: finished talking. Commit: locked. Discard: done. */
  ready: boolean[];
  guildRow: (GuildId | null)[];
  offers: Offer[];
  pledges: Pledge[];
  nextId: number;
  /** Districts holding a steading Tiska has already slid this flood. */
  slid: DistrictId[];
  /** Free levees Varrun has placed this flood. */
  freeLevees: number;
  result: GameResult | null;
}

export interface SecretState {
  rng: RngState;
  hands: number[][];
  decks: number[][];
  commits: Commit[];
  prophecies: ProphecyId[][];
  omens: OmenId[];
  guildDeck: GuildId[];
}

export interface GameState extends PublicState {
  secret: SecretState;
}

/** One player's own hidden things. */
export interface OwnSecrets {
  hand: number[];
  prophecies: ProphecyId[];
  commit: Commit;
}

declare const viewBrand: unique symbol;

/**
 * What one seat may legally see. Only `viewFor` can make one, so code that asks for a
 * `PlayerView`, such as every bot, cannot be handed the full state by mistake.
 */
export interface PlayerView extends PublicState {
  readonly [viewBrand]: true;
  /** The seat looking, or null for the shared table view. */
  viewer: Seat | null;
  own: OwnSecrets | null;
  counts: { hands: number[]; decks: number[]; guildDeck: number };
  /** Once everyone has locked: which tiers hold a card, and where the Sluice marker is. */
  committed: { tiers: boolean[]; sluice: number | null }[] | null;
}

export type Action =
  | { type: 'advance' }
  | { type: 'place'; seat: Seat; district: DistrictId }
  | { type: 'settle'; seat: Seat; district: DistrictId }
  | { type: 'raise'; seat: Seat; district: DistrictId }
  | { type: 'embank'; seat: Seat; district: DistrictId }
  | { type: 'commission'; seat: Seat; slot: number; card: GuildId }
  | { type: 'tithe'; seat: Seat }
  | { type: 'gather'; seat: Seat; take: 'grain' | 'cards' }
  | { type: 'slide'; seat: Seat; from: DistrictId; to: DistrictId }
  | { type: 'freeLevee'; seat: Seat; district: DistrictId }
  | { type: 'skip'; seat: Seat }
  | { type: 'give'; seat: Seat; to: Seat; grain: number }
  | { type: 'offer'; seat: Seat; to: Seat; give: Bundle; ask: Bundle }
  | { type: 'answer'; seat: Seat; offer: number; accept: boolean }
  | { type: 'withdraw'; seat: Seat; offer: number }
  | { type: 'pledge'; seat: Seat; to: Seat; tier: number; side: Side }
  | { type: 'ready'; seat: Seat; ready: boolean }
  | { type: 'endParley' }
  | { type: 'putCard'; seat: Seat; tier: number; strength: number; side: Side }
  | { type: 'takeBack'; seat: Seat; tier: number }
  | { type: 'sluice'; seat: Seat; tier: number | null }
  | { type: 'lock'; seat: Seat }
  | { type: 'commit'; seat: Seat; cards: (CommittedCard | null)[]; sluice: number | null }
  | { type: 'turnCard'; seat: Seat; tier: number }
  | { type: 'discard'; seat: Seat; cards: number[] };

export type SeatAction = Extract<Action, { seat: Seat }>;

export type GrainSource = 'flood' | 'earlyRains' | 'relief' | 'gather' | 'beside' | 'granaryLease' | 'siltRights' | 'ombrel';

export type GameEvent =
  | { type: 'gameStarted'; firstPlayer: Seat }
  | { type: 'placed'; seat: Seat; district: DistrictId }
  | { type: 'floodBegan'; flood: number; omen: OmenId; lastFlood: boolean }
  | { type: 'grain'; seat: Seat; amount: number; source: GrainSource; district?: DistrictId }
  | { type: 'drew'; seat: Seat; amount: number; wanted: number; cards: number[] | null }
  | { type: 'reshuffled'; seat: Seat; amount: number }
  | { type: 'firstVoice'; seat: Seat; tied: Seat[] }
  | { type: 'settled'; seat: Seat; district: DistrictId; cost: number }
  | { type: 'raised'; seat: Seat; district: DistrictId; cost: number }
  | { type: 'embanked'; seat: Seat; district: DistrictId; cost: number; free: boolean }
  | { type: 'commissioned'; seat: Seat; card: GuildId; cost: number; slot: number; refill: GuildId | null }
  | { type: 'tithed'; seat: Seat; cost: number; points: number }
  | { type: 'slid'; seat: Seat; from: DistrictId; to: DistrictId }
  | { type: 'skipped'; seat: Seat; what: 'slide' | 'freeLevee' | 'turnCard' }
  | { type: 'parleyBegan' }
  | { type: 'gave'; seat: Seat; to: Seat; grain: number }
  | { type: 'offered'; offer: Offer }
  | { type: 'offerClosed'; offer: Offer; how: 'accepted' | 'declined' | 'withdrawn' | 'expired' }
  | { type: 'pledged'; pledge: Pledge }
  | { type: 'parleyEnded' }
  | { type: 'drafted'; seat: Seat }
  | { type: 'locked'; seat: Seat }
  | { type: 'allLocked' }
  | { type: 'tierResolved'; reveal: TierReveal }
  | { type: 'pledgeJudged'; pledge: Pledge; shown: Side | null }
  | { type: 'cardTurned'; seat: Seat; tier: number }
  | { type: 'stilthouseScored'; seat: Seat; district: DistrictId; points: number; silt: number; highStilts: number; drumTowers: number }
  | { type: 'leveeTook'; district: DistrictId; seat: Seat; points: number; saved: Seat[] }
  | { type: 'steadingLost'; seat: Seat; district: DistrictId; points: number }
  | { type: 'silted'; district: DistrictId; from: number; to: number }
  | { type: 'discarded'; seat: Seat; cards: number[] }
  | { type: 'finalPoints'; seat: Seat; source: ScoreSource; points: number }
  | { type: 'gameOver'; result: GameResult };

export type ApplyResult = { ok: true; state: GameState; events: GameEvent[] } | { ok: false; state: GameState; reason: string };
