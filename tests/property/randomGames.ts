import { expect, it } from 'vitest';
import { SCORE_SOURCES } from '@game/data';
import {
  applyAction,
  createGame,
  seedRng,
  slotLimit,
  viewFor,
  viewEvents,
  legalInView,
  legalActions,
  type Action,
  type GameEvent,
  type GameState,
} from '@game/engine';
import { mirrorAction, mirrorState, randomAction, randomSetup, scramble } from '../randomPlay.ts';
import { currentCards, same } from '../helpers.ts';

/** Longer than any real game. Reaching it means the game has stopped moving. */
const STUCK = 6000;

function checkInvariants(s: GameState): void {
  const slots = slotLimit(s);
  for (const place of s.board) {
    if (place.pieces.length > slots) throw new Error('Too many pieces in a district.');
    if (new Set(place.pieces.map((p) => p.owner)).size !== place.pieces.length) throw new Error('Two pieces of one player in a district.');
    if (place.silt < 0 || place.silt > s.rules.maxSilt) throw new Error(`Silt is ${place.silt}.`);
  }
  s.players.forEach((p, seat) => {
    if (p.grain < 0 || !Number.isInteger(p.grain)) throw new Error(`Grain is ${p.grain}.`);
    const cards = currentCards(s, seat).length;
    if (cards !== s.rules.currentDeck.length + p.springTides) throw new Error(`Seat ${seat} has ${cards} Current cards.`);
    let steadings = p.steadings;
    let stilthouses = p.stilthouses;
    for (const place of s.board) {
      for (const piece of place.pieces) {
        if (piece.owner !== seat) continue;
        if (piece.kind === 'steading') steadings++;
        else stilthouses++;
      }
    }
    if (steadings !== s.rules.steadingSupply || stilthouses !== s.rules.stilthouseSupply) throw new Error('A piece was lost or invented.');
    if (p.guild.length > s.rules.guildLimit) throw new Error('Too many guild cards.');
    let seals = p.seals + s.pledges.filter((pledge) => pledge.from === seat && pledge.status === 'open').length;
    for (const other of s.players) seals += other.heldSeals.filter((owner) => owner === seat).length;
    if (seals !== s.rules.sealSupply) throw new Error('A seal was lost or invented.');
    const points = SCORE_SOURCES.reduce((sum, source) => sum + p.sources[source], 0);
    if (points !== p.points) throw new Error('Points do not match their sources.');
  });
}

/** Everything that must match when west and east are swapped. */
function comparable(s: GameState) {
  return { ...s, reveals: [] };
}

const revealTotals = (s: GameState) => s.reveals.map((r) => [r.west.total, r.east.total, r.decidedBy]);
const swapTotals = (s: GameState) => s.reveals.map((r) => [r.east.total, r.west.total, r.decidedBy]);

function mustMatch(actual: unknown, expected: unknown): void {
  if (!same(actual, expected)) expect(actual).toEqual(expected);
}

/** What a seat could learn from the events alone. */
function checkEvents(events: GameEvent[], seat: number): void {
  for (const event of viewEvents(events, seat)) {
    if (event.type === 'drew' && event.seat !== seat && event.cards !== null) throw new Error('Drawn cards were shown.');
    if (event.type === 'drafted' && event.seat !== seat) throw new Error('A change of plan was shown.');
  }
}

/**
 * Plays random games at one table size and checks the promises the engine makes.
 * Each size is its own test file so that they run side by side.
 */
export function randomGamesAt(count: number, games: number): void {
  it(`${games} random games at ${count} players keep every promise`, () => {
    let finished = 0;
    for (let game = 0; game < games; game++) {
      const seed = `property-${count}-${game}`;
      const rng = seedRng(`play-${seed}`);
      const setup = randomSetup(count, rng);
      const start = createGame(setup, seed);
      let s = start;
      let mirrored = mirrorState(start);
      const actions: Action[] = [];
      while (s.phase !== 'finished') {
        if (actions.length > STUCK) throw new Error(`${seed} never ended. It is stuck in ${s.phase}.`);
        const action = randomAction(s, rng);
        const result = applyAction(s, action);
        if (!result.ok) throw new Error(`${seed}: ${JSON.stringify(action)} was refused: ${result.reason}`);
        const other = applyAction(mirrored, mirrorAction(action));
        if (!other.ok) throw new Error(`${seed}: the mirrored action was refused: ${other.reason}`);
        s = result.state;
        mirrored = other.state;
        actions.push(action);
        checkInvariants(s);
        checkEvents(result.events, actions.length % count);
        if (action.type === 'advance') mustMatch(swapTotals(mirrored), revealTotals(s));

        // Looking in on some moments, not all, keeps this quick. Every phase is reached many times.
        if (actions.length % 13 === 0) {
          const viewer = actions.length % count;
          const twin = scramble(s, viewer, rng);
          mustMatch(viewFor(twin, viewer), viewFor(s, viewer));
          mustMatch(viewFor(twin, null), viewFor(s, null));
          mustMatch(legalInView(viewFor(s, viewer)), legalActions(s, viewer));
        }
      }
      mustMatch(comparable(mirrored), comparable(mirrorState(s)));

      let replay = createGame(setup, seed);
      for (const action of actions) {
        const result = applyAction(replay, action);
        if (!result.ok) throw new Error(`Replay refused ${JSON.stringify(action)}.`);
        replay = result.state;
      }
      mustMatch(replay, s);
      finished++;
    }
    expect(finished).toBe(games);
  });
}
