import { randomUUID } from 'node:crypto';
import { type Bot, chooseStyles, createBot, type Difficulty } from '@game/bots';
import {
  type Action,
  applyAction,
  createGame,
  type GameEvent,
  type GameSetup,
  type GameState,
  isAutomatic,
  type PlayerView,
  type Seat,
  type SeatAction,
  viewEvents,
  viewFor,
  waitingFor,
} from '@game/engine';
import type { Step } from '@game/online';
import { type Playtest, recordOf, type ScreenFacts } from '@game/records';

interface Played {
  number: number;
  flood: number;
  events: GameEvent[];
  state: GameState;
  bot: Seat | null;
}

/**
 * One game being played online. This is the only place on the server that holds the full state,
 * and nothing leaves it except through `viewFor` and `viewEvents`.
 */
export class Table {
  /** The name of this game's record. It is not the seed, which could be used to work out the cards. */
  readonly id = randomUUID();
  private state: GameState;
  private readonly bots: Bot[];
  private readonly history: { flood: number; events: GameEvent[] }[] = [];
  /** Steps not yet sent to the players. */
  private fresh: Played[] = [];
  /** How many steps there have been. */
  steps = 0;

  constructor(
    setup: GameSetup,
    difficulty: Difficulty,
    /** Whether the computer plays a seat at this moment. */
    private readonly isBot: (seat: Seat) => boolean,
  ) {
    const seed = randomUUID();
    this.state = createGame(setup, seed);
    // Every seat has one, ready to step in for a player who drops out.
    this.bots = chooseStyles(setup.players.length, difficulty, seed).map((style, seat) =>
      createBot({ style, difficulty, seed: `${seed}-${seat}` }),
    );
  }

  get phase() {
    return this.state.phase;
  }

  get flood(): number {
    return this.state.flood;
  }

  get seats(): Seat[] {
    return this.state.players.map((_, seat) => seat);
  }

  /** Counts decisions, so that a clock can tell one turn from the next. */
  get turnCount(): number {
    return this.state.turnCount;
  }

  /** Seats the game is waiting for, whoever plays them. */
  waitingFor(): Seat[] {
    return waitingFor(this.state);
  }

  viewFor(seat: Seat): PlayerView {
    return viewFor(this.state, seat);
  }

  historyFor(seat: Seat): { flood: number; events: GameEvent[] }[] {
    return this.history.flatMap(({ flood, events }) => {
      const seen = viewEvents(events, seat);
      return seen.length > 0 ? [{ flood, events: seen }] : [];
    });
  }

  /** What is written down about the finished game: what anyone at the table could see, without names. */
  record(facts: ScreenFacts): Playtest {
    return recordOf(viewFor(this.state, null), facts);
  }

  /** Does what a player asked, or says why it cannot be done. */
  act(action: SeatAction): string | null {
    const result = applyAction(this.state, action);
    if (!result.ok) return result.reason;
    this.keep(result.state, result.events, null);
    return null;
  }

  /** Plays on by itself until a person has something to decide. */
  carryOn(): void {
    while (this.state.phase !== 'finished') {
      if (isAutomatic(this.state.phase)) this.must({ type: 'advance' }, null);
      else {
        const seat = this.nextBot();
        if (seat === null || !this.letBotAct(seat)) return;
      }
    }
  }

  /** Time is up for Parley. */
  endParley(): void {
    if (this.state.phase === 'parley') this.must({ type: 'endParley' }, null);
  }

  /** Time is up for a player: the cards they had laid down are locked, and anything else is decided by the computer. */
  decideFor(seat: Seat): void {
    if (!this.waitingFor().includes(seat)) return;
    const drafted = this.state.phase === 'commit' && this.state.secret.commits[seat]?.cards.some(Boolean);
    if (drafted) this.must({ type: 'lock', seat }, null);
    else this.letBotAct(seat);
  }

  /** What has happened since the last call, as each seat may see it. Seats that saw nothing get an empty list. */
  takeSteps(seats: Seat[]): Step[][] {
    const fresh = this.fresh;
    this.fresh = [];
    return seats.map((seat) =>
      fresh.flatMap(({ number, events, state, bot }) => {
        const seen = viewEvents(events, seat);
        // A rival moving cards about in secret is nobody else's business, not even that it happened.
        if (seen.length === 0 && events.length > 0) return [];
        return [{ number, events: seen, view: viewFor(state, seat), bot }];
      }),
    );
  }

  private nextBot(): Seat | null {
    // Offers come first: a computer player that has finished talking still answers.
    const asked = this.state.phase === 'parley' ? this.state.offers.find((offer) => this.isBot(offer.to)) : undefined;
    return asked?.to ?? this.waitingFor().find((seat) => this.isBot(seat)) ?? null;
  }

  private letBotAct(seat: Seat): boolean {
    const action = this.bots[seat]!.act(viewFor(this.state, seat));
    if (!action) return false;
    this.must(action, seat);
    return true;
  }

  private must(action: Action, bot: Seat | null): void {
    const result = applyAction(this.state, action);
    if (!result.ok) throw new Error(`The game could not go on: ${result.reason}`);
    this.keep(result.state, result.events, bot);
  }

  private keep(state: GameState, events: GameEvent[], bot: Seat | null): void {
    this.state = state;
    this.steps++;
    this.fresh.push({ number: this.steps, flood: state.flood, events, state, bot });
    if (events.length > 0) this.history.push({ flood: state.flood, events });
  }
}
