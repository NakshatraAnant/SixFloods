import { type Bot, chooseStyles, createBot } from '@game/bots';
import { type DistrictId, districtAt, districtName, type HouseId, positionOf, type Side, tierOf } from '@game/data';
import {
  type Action,
  applyAction,
  createGame,
  type GameEvent,
  type GameState,
  isAutomatic,
  projectCourse,
  type Seat,
  viewEvents,
  viewFor,
  waitingFor,
  whyNot,
} from '@game/engine';
import { GameSession, type Shown } from '../game/session.ts';

/** The visitor's seat. */
export const YOU: Seat = 0;

const TABLE: { name: string; house: HouseId }[] = [
  { name: 'You', house: 'ishel' },
  { name: 'Asha', house: 'kesh' },
  { name: 'Ben', house: 'ombrel' },
  { name: 'Dina', house: 'tiska' },
];

/** The first game a visitor sees. Here the wind alone would take one of their houses, so there is something to push for. */
export const FIRST_SEED = 'delta-6069';

/** A tier takes a little less time than in a game, because nobody here has to follow every card. */
const TIER_BEATS_HERE = [250, 420, 450, 780];

/**
 * A First Flood game on the front page. The rules engine and the computer players are the real ones. The visitor only
 * pushes the river: between floods the computer builds for everyone, the visitor included.
 */
export class DemoGame extends GameSession {
  private state!: GameState;
  private bots!: Bot[];
  /** Where the visitor's own pushes would have led, to compare with what happened. */
  aim: readonly number[] = [];
  private seed: string;

  constructor(seed = FIRST_SEED) {
    super();
    this.seed = seed;
    this.deal();
  }

  private deal(): void {
    this.state = createGame({ players: TABLE, mode: 'first-flood', housePowers: false }, this.seed);
    this.bots = chooseStyles(TABLE.length, 'normal', this.seed).map((style, seat) =>
      createBot({ style, difficulty: 'normal', seed: `${this.seed}-${seat}` }),
    );
    this.build();
    this.resumeFrom([], []);
    this.shown = {
      view: viewFor(this.state, YOU),
      seat: YOU,
      cover: null,
      open: null,
      people: [YOU],
      bots: TABLE.flatMap((_, seat) => (seat === YOU ? [] : [seat])),
      thinking: null,
      moment: null,
      log: [],
      harvest: [],
      paused: false,
      resting: false,
      sending: false,
    };
  }

  protected you(): Seat {
    return YOU;
  }

  protected standing(): Pick<Shown, 'seat' | 'cover' | 'open'> {
    return { seat: this.state.phase === 'commit' ? YOU : null, cover: null, open: null };
  }

  protected override beats(events: GameEvent[], byPerson: boolean): number[] {
    return events.some((event) => event.type === 'tierResolved') ? TIER_BEATS_HERE : super.beats(events, byPerson);
  }

  // ------------------------------------------------------------ What the visitor does

  why(action: Action): string | null {
    return whyNot(this.state, action);
  }

  act(action: Action): string | null {
    const result = applyAction(this.state, action);
    if (!result.ok) return result.reason;
    this.state = result.state;
    this.change({ view: viewFor(this.state, YOU), ...this.standing() });
    return null;
  }

  /** Pushes a tier one way with the strongest card left. Pushing the same way again takes the card back. */
  push = (tier: number, side: Side): string | null => {
    const { commits, hands } = this.state.secret;
    const there = commits[YOU]!.cards[tier - 1];
    if (there?.side === side) return this.act({ type: 'takeBack', seat: YOU, tier });
    const strength = there?.strength ?? Math.max(0, ...hands[YOU]!);
    if (strength === 0) return 'You have no card left. Take one back to use it here.';
    return this.act({ type: 'putCard', seat: YOU, tier, strength, side });
  };

  /** Pushes towards a district someone points at on the board. */
  pushTo = (district: DistrictId): string | null => {
    const tier = tierOf(district);
    const commit = this.state.secret.commits[YOU]!;
    const { above } = projectCourse(this.shown.view, YOU, commit)[tier - 1]!;
    const wanted = positionOf(district);
    if (wanted !== above && wanted !== above + 1) {
      const from = tier === 1 ? 'the Head' : districtName(districtAt(tier - 1, above));
      return `From ${from} the river can only turn to ${districtName(districtAt(tier, above))} or ${districtName(districtAt(tier, above + 1))}.`;
    }
    const side = wanted === above ? 'W' : 'E';
    return commit.cards[tier - 1]?.side === side ? null : this.push(tier, side);
  };

  /** Everyone has pushed. */
  run = (): void => {
    if (this.shown.seat === null) return;
    this.aim = projectCourse(this.shown.view, YOU, this.state.secret.commits[YOU]!).map((tier) => tier.position);
    this.move({ type: 'lock', seat: YOU });
    while (this.state.phase === 'commit') this.move(this.next());
    this.ahead = { log: [], harvest: [] };
    this.change({ ...this.standing(), view: viewFor(this.state, YOU), harvest: [] });
    this.carryOn();
  };

  goOn = (): void => {
    if (!this.shown.resting || this.state.phase === 'finished') return;
    this.build();
    this.change({ view: viewFor(this.state, YOU), ...this.standing(), resting: false, moment: null });
  };

  /** Another game, with other cards and other rivals. */
  again = (): void => {
    this.close();
    this.seed = `visit-${Math.floor(Math.random() * 1e9)}`;
    this.deal();
    this.change({});
  };

  // ------------------------------------------------------------ The game by itself

  /** Makes a move and says what happened. */
  private move(action: Action): GameEvent[] {
    const result = applyAction(this.state, action);
    if (!result.ok) throw new Error(result.reason);
    this.state = result.state;
    return result.events;
  }

  private next(): Action {
    const { state } = this;
    if (isAutomatic(state.phase)) return { type: 'advance' };
    const seat = (state.phase === 'parley' ? state.offers[0]?.to : undefined) ?? waitingFor(state)[0]!;
    const action = this.bots[seat]!.act(viewFor(state, seat));
    if (!action) throw new Error(`Nobody can move in ${state.phase}.`);
    return action;
  }

  /** The months between two floods, out of sight. */
  private build(): void {
    while (this.state.phase !== 'commit' && this.state.phase !== 'finished') this.move(this.next());
  }

  private carryOn = (): void => {
    const { phase } = this.state;
    if (phase === 'scoring') this.build();
    if (this.state.phase === 'finished' || phase === 'omen') {
      this.stopHere({ view: viewFor(this.state, YOU), resting: true, moment: null });
      return;
    }
    const events = this.move(this.next());
    this.present(viewFor(this.state, YOU), viewEvents(events, YOU), false, this.carryOn);
  };
}
