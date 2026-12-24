import type { HouseId, Rules } from '@game/data';
import { createBot, type Difficulty, type Skill, type Style, type Temperament } from '@game/bots';
import { applyInPlace, createGame, isAutomatic, viewFor, waitingFor, type GameMode, type GameState } from '@game/engine';

export interface SeatPlan {
  house?: HouseId;
  style: Style;
  difficulty: Difficulty;
  temperament?: Partial<Temperament>;
  skill?: Partial<Skill>;
}

export interface GamePlan {
  seats: SeatPlan[];
  rules: Rules;
  mode?: GameMode;
  shortWorks?: boolean;
  housePowers?: boolean;
  seed: string;
}

/** More steps than any real game takes. Reaching it means something is stuck. */
const STEP_LIMIT = 5000;

/** Plays one game to the end between computer players, each seeing only its own view. */
export function playGame(plan: GamePlan, watch?: (state: GameState) => void): GameState {
  const state = createGame(
    {
      players: plan.seats.map((seat, i) => ({ name: `Seat ${i + 1}`, house: seat.house })),
      rules: plan.rules,
      mode: plan.mode,
      shortWorks: plan.shortWorks,
      housePowers: plan.housePowers,
    },
    plan.seed,
  );
  const bots = plan.seats.map((seat, i) => createBot({ ...seat, seed: `${plan.seed}-${i}` }));
  for (let steps = 0; state.phase !== 'finished'; steps++) {
    if (steps > STEP_LIMIT) throw new Error(`Game ${plan.seed} is stuck in ${state.phase}.`);
    if (isAutomatic(state.phase)) {
      applyInPlace(state, { type: 'advance' });
      watch?.(state);
      continue;
    }
    for (const seat of waitingFor(state)) {
      const action = bots[seat]?.act(viewFor(state, seat));
      if (!action) continue;
      const reason = applyInPlace(state, action);
      if (reason) throw new Error(`Bot in seat ${seat + 1} tried ${JSON.stringify(action)}: ${reason}`);
      // An answer or an offer can change who is waiting, so ask again.
      break;
    }
  }
  return state;
}
