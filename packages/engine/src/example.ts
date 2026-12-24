import { EXAMPLE, findDistrict, positionOf, RULES, type Rules } from '@game/data';
import { createGame, emptyCommit } from './create.ts';
import { applyAction, cloneState } from './engine.ts';
import { waitingFor } from './legal.ts';
import type { GameState, PublicState } from './types.ts';

export interface ExamplePlay {
  names: string[];
  /** The table as the river starts to run. */
  before: PublicState;
  /** The table once it has reached the sea. */
  after: PublicState;
}

/** Plays the worked example through the real rules, so the rulebook can never disagree with the game. */
export function playExample(rules: Rules = RULES): ExamplePlay {
  const names = EXAMPLE.players.map((p) => p.name);
  const seat = (name: string) => names.indexOf(name);
  const state: GameState = createGame(
    { players: EXAMPLE.players.map((p) => ({ name: p.name, house: p.house })), rules, firstPlayer: 0 },
    'worked example',
  );
  state.phase = 'river';
  state.flood = EXAMPLE.flood;
  state.omen = EXAMPLE.omen;
  state.turn = null;
  state.oldBed = EXAMPLE.oldBed.map((name) => positionOf(findDistrict(name)));
  for (const levee of EXAMPLE.levees) state.board[findDistrict(levee.district)]!.levee = seat(levee.player);
  state.secret.commits = names.map(emptyCommit);
  for (const card of EXAMPLE.cards) {
    const commit = state.secret.commits[seat(card.player)]!;
    commit.cards[card.tier - 1] = { strength: card.strength, side: card.side };
    if (card.sluice) commit.sluice = card.tier;
  }
  const before = cloneState(state);
  let now = state;
  while (now.phase === 'river' || now.phase === 'turnCard') {
    const [waiting] = waitingFor(now);
    const step = applyAction(now, waiting === undefined ? { type: 'advance' } : { type: 'skip', seat: waiting });
    if (!step.ok) throw new Error(step.reason);
    now = step.state;
  }
  return { names, before, after: now };
}
