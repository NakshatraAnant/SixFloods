import { type DistrictId, SCORE_SOURCES, TIER_COUNT } from '@game/data';
import { noPoints } from './create.ts';
import { must } from './helpers.ts';
import { openActions, refusal } from './legal.ts';
import { type EventSink, endPoints, perform } from './perform.ts';
import type { Action, ApplyResult, Commit, GameEvent, GameState, OwnSecrets, PlayerView, Seat, Sources } from './types.ts';

function ownSecrets(s: GameState, seat: Seat): OwnSecrets | null {
  const hand = s.secret.hands[seat];
  const prophecies = s.secret.prophecies[seat];
  const commit = s.secret.commits[seat];
  return hand && prophecies && commit ? { hand, prophecies, commit } : null;
}

/** Every action open to a seat, except two-sided offers and the one-step `commit`. */
export function legalActions(s: GameState, seat: Seat): Action[] {
  return openActions(s, ownSecrets(s, seat), seat);
}

/** Why an action is not allowed, in plain English, or null if it is. */
export function whyNot(s: GameState, action: Action): string | null {
  return refusal(s, 'seat' in action ? ownSecrets(s, action.seat) : null, action);
}

/** The same two questions, asked by someone who can only see their own cards. */
export function legalInView(view: PlayerView): Action[] {
  return view.viewer === null ? [] : openActions(view, view.own, view.viewer);
}

export function whyNotInView(view: PlayerView, action: Action): string | null {
  if ('seat' in action && action.seat !== view.viewer) return 'You can only act for yourself.';
  return refusal(view, view.own, action);
}

/** Returns a new state and the events that led to it. The state passed in is never changed. */
export function applyAction(state: GameState, action: Action): ApplyResult {
  const reason = whyNot(state, action);
  if (reason !== null) return { ok: false, state, reason };
  const next = cloneState(state);
  const events: GameEvent[] = [];
  perform(next, action, events);
  return { ok: true, state: next, events };
}

/** For the simulator: changes the state in place. Returns the refusal, or null if it was done. */
export function applyInPlace(state: GameState, action: Action, events: EventSink = null): string | null {
  const reason = whyNot(state, action);
  if (reason === null) perform(state, action, events);
  return reason;
}

function cloneCommit(commit: Commit): Commit {
  return { cards: commit.cards.map((card) => (card ? { ...card } : null)), sluice: commit.sluice };
}

/** A full copy. Rules, configuration, finished reveals and offers never change, so they are shared. */
export function cloneState(s: GameState): GameState {
  return {
    ...s,
    board: s.board.map((place) => ({ silt: place.silt, levee: place.levee, pieces: place.pieces.map((p) => ({ ...p })) })),
    players: s.players.map((p) => ({
      ...p,
      sources: { ...p.sources },
      heldSeals: [...p.heldSeals],
      guild: [...p.guild],
      discard: [...p.discard],
    })),
    pastOmens: [...s.pastOmens],
    oldBed: s.oldBed ? [...s.oldBed] : null,
    course: [...s.course],
    reveals: [...s.reveals],
    courses: [...s.courses],
    ready: [...s.ready],
    guildRow: [...s.guildRow],
    offers: [...s.offers],
    pledges: s.pledges.map((pledge) => ({ ...pledge })),
    slid: [...s.slid],
    secret: {
      rng: [...s.secret.rng],
      hands: s.secret.hands.map((hand) => [...hand]),
      decks: s.secret.decks.map((deck) => [...deck]),
      commits: s.secret.commits.map(cloneCommit),
      prophecies: s.secret.prophecies.map((cards) => [...cards]),
      omens: [...s.secret.omens],
      guildDeck: [...s.secret.guildDeck],
    },
  };
}

/**
 * What one seat may see. Pass null for the shared table view, which shows nobody's secrets.
 * Everything hidden sits in `state.secret`, and this is the only door out of it.
 */
export function viewFor(s: GameState, viewer: Seat | null): PlayerView {
  const { secret, ...visible } = s;
  const own = viewer === null ? null : ownSecrets(s, viewer);
  const allLocked = s.phase === 'river' || s.phase === 'turnCard';
  // Until everyone has locked, cards laid down still count as held. Otherwise rivals could tell how far someone has got.
  const laidDown = (seat: Seat) => (s.phase === 'commit' ? (secret.commits[seat]?.cards.filter(Boolean).length ?? 0) : 0);
  return {
    ...visible,
    viewer,
    own: own && { hand: [...own.hand], prophecies: [...own.prophecies], commit: cloneCommit(own.commit) },
    counts: {
      hands: secret.hands.map((hand, seat) => hand.length + laidDown(seat)),
      decks: secret.decks.map((deck) => deck.length),
      guildDeck: secret.guildDeck.length,
    },
    committed: allLocked ? secret.commits.map((commit) => ({ tiers: commit.cards.map(Boolean), sluice: commit.sluice })) : null,
  } as PlayerView;
}

/** Removes the parts of each event that this seat may not see. */
export function viewEvents(events: GameEvent[], viewer: Seat | null): GameEvent[] {
  const visible: GameEvent[] = [];
  for (const event of events) {
    if (event.type === 'drafted' && event.seat !== viewer) continue;
    visible.push(event.type === 'drew' && event.seat !== viewer ? { ...event, cards: null } : event);
  }
  return visible;
}

export interface SeatScore {
  seat: Seat;
  /** Points already scored. */
  now: number;
  /** What the end of the game would add if it came now, by source. All zero once the game is over. */
  atEnd: Sources;
  /** `now` and `atEnd` together, by source. */
  sources: Sources;
  total: number;
}

function scoreSeat(s: GameState | PlayerView, seat: Seat, prophecies: OwnSecrets['prophecies']): SeatScore {
  const player = must(s.players[seat], 'player');
  const mouth = s.oldBed?.[TIER_COUNT - 1] ?? null;
  const atEnd = s.phase === 'finished' ? noPoints() : endPoints(s, seat, prophecies, mouth);
  const sources = noPoints();
  let total = player.points;
  for (const source of SCORE_SOURCES) {
    sources[source] = player.sources[source] + atEnd[source];
    total += atEnd[source];
  }
  return { seat, now: player.points, atEnd, sources, total };
}

/** Every seat's score, and what it would be if the game ended now. */
export function score(s: GameState): SeatScore[] {
  return s.players.map((_, seat) => scoreSeat(s, seat, s.secret.prophecies[seat] ?? []));
}

/** The same, as one player sees it: rivals' prophecies are left out. */
export function scoreInView(view: PlayerView): SeatScore[] {
  return view.players.map((_, seat) => scoreSeat(view, seat, seat === view.viewer ? (view.own?.prophecies ?? []) : []));
}

/** The river as it lies now: this flood's course so far, or last flood's bed while people plan. */
export function riverNow(s: PlayerView | GameState): number[] {
  return s.course.length > 0 ? s.course : (s.oldBed ?? []);
}

export type { DistrictId };
