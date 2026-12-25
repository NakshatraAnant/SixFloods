import { PRESETS, type HouseId, type PresetId } from '@game/data';
import { chooseStyles, createBot, type Bot, type Difficulty } from '@game/bots';
import {
  applyAction,
  createGame,
  isAutomatic,
  viewEvents,
  viewFor,
  waitingFor,
  whyNot,
  type Action,
  type GameEvent,
  type GameMode,
  type GameState,
  type PlayerView,
  type Seat,
} from '@game/engine';
import { type Answers, type Playtest, recordOf, withAnswers } from '@game/records';
import { newId } from '../ids.ts';
import { post } from '../outbox.ts';
import { getSettings, pace } from '../settings.ts';
import { forget, readSaved, save } from '../store.ts';
import type { LogLine } from './log.ts';
import { thinkingTime } from './pacing.ts';
import { GameSession, type Cover, type Shown } from './session.ts';
import { Stopwatch, type WatchNotes } from './stopwatch.ts';

export interface LocalSetup {
  seats: { name: string; bot: boolean; house?: HouseId }[];
  mode: GameMode;
  housePowers: boolean;
  shortWorks: boolean;
  difficulty: Difficulty;
  preset: PresetId;
  /** Tutorial games and tests choose who starts. */
  firstPlayer?: Seat;
}

interface SavedGame {
  format: 1;
  setup: LocalSetup;
  seed: string;
  state: GameState;
  log: LogLine[];
  harvest: GameEvent[];
  watch?: WatchNotes;
  /** Once the game is over: what is written down about it, and what each player has said since. */
  written?: Playtest | null;
  said?: Record<Seat, Answers>;
}

const KEY = 'game';

export function savedGame(): SavedGame | null {
  const saved = readSaved<SavedGame>(KEY);
  return saved?.format === 1 && saved.state?.secret ? saved : null;
}

export function forgetGame(): void {
  forget(KEY);
}

/** What a player does in private. Everything else happens in front of the whole table. */
const PRIVATE: Partial<Record<Action['type'], true>> = { lock: true, commit: true, discard: true, turnCard: true };

/** A game played on one device, by one person against bots or by several people passing it round. */
export class LocalGame extends GameSession {
  readonly setup: LocalSetup;
  readonly seed: string;
  private state: GameState;
  private bots: (Bot | null)[];
  private people: Seat[];
  /** Pass-and-play: the seat whose secrets may be on screen. */
  private open: Seat | null = null;
  /** Pass-and-play: someone has asked to look at their cards. */
  private asking: Seat | null = null;
  private restedAfter = 0;
  private written: Playtest | null;
  private said: Record<Seat, Answers>;

  constructor(setup: LocalSetup, seed: string, saved?: SavedGame) {
    super();
    this.watch = new Stopwatch(saved?.watch);
    this.written = saved?.written ?? null;
    this.said = saved?.said ?? {};
    this.setup = setup;
    this.seed = seed;
    this.state =
      saved?.state ??
      createGame(
        {
          players: setup.seats.map(({ name, house }) => (house ? { name, house } : { name })),
          mode: setup.mode,
          housePowers: setup.housePowers,
          shortWorks: setup.shortWorks,
          rules: PRESETS[setup.preset].rules,
          ...(setup.firstPlayer === undefined ? {} : { firstPlayer: setup.firstPlayer }),
        },
        seed,
      );
    const styles = chooseStyles(setup.seats.length, setup.difficulty, seed);
    this.bots = setup.seats.map((seat, i) =>
      seat.bot ? createBot({ style: styles[i]!, difficulty: setup.difficulty, seed: `${seed}-${i}-${this.state.flood}` }) : null,
    );
    this.people = setup.seats.flatMap((seat, i) => (seat.bot ? [] : [i]));
    const view = this.see();
    this.shown = {
      view,
      ...this.standing(view),
      people: this.people,
      bots: setup.seats.flatMap((seat, i) => (seat.bot ? [i] : [])),
      thinking: null,
      moment: null,
      log: saved?.log ?? [],
      harvest: saved?.harvest ?? [],
      paused: false,
      resting: false,
      sending: false,
    };
    this.resumeFrom(this.shown.log, this.shown.harvest);
  }

  static resume(saved: SavedGame): LocalGame {
    return new LocalGame(saved.setup, saved.seed, saved);
  }

  /** Begins, or carries on after the page was closed. */
  start(): void {
    if (!this.written) this.watch.start();
    this.save();
    this.clock.run(200, this.carryOn);
  }

  get alone(): boolean {
    return this.people.length === 1;
  }

  protected you(): Seat | null {
    return this.alone ? this.people[0]! : null;
  }

  private viewer(): Seat | null {
    return this.alone ? this.people[0]! : this.open;
  }

  private see(): PlayerView {
    return viewFor(this.state, this.viewer());
  }

  // ------------------------------------------------------------ Who may act, and what must be covered

  protected standing(view: PlayerView): Pick<Shown, 'seat' | 'cover' | 'open'> {
    const cover = this.alone ? null : this.coverFor(view);
    return { cover, open: cover ? null : this.open, seat: cover ? null : this.actor(view) };
  }

  /** The person whose controls belong on screen. */
  private actor(view: PlayerView): Seat | null {
    const mayAct = (seat: Seat) => this.people.includes(seat) && (this.alone || this.open === seat);
    switch (view.phase) {
      case 'setup':
      case 'works':
      case 'slide':
      case 'freeLevee':
        return view.turn !== null && this.people.includes(view.turn) ? view.turn : null;
      case 'turnCard':
        return view.turn !== null && mayAct(view.turn) ? view.turn : null;
      case 'commit':
      case 'discard':
        return waitingFor(view).find(mayAct) ?? null;
      case 'parley':
        return this.alone ? this.people[0]! : null;
      default:
        return null;
    }
  }

  private coverFor(view: PlayerView): Cover | null {
    const needs = (seat: Seat | null | undefined, why: Cover['why']): Cover | null =>
      seat !== null && seat !== undefined && this.people.includes(seat) && this.open !== seat ? { seat, why } : null;
    if (view.phase === 'commit' || view.phase === 'discard') {
      if (this.open !== null && waitingFor(view).includes(this.open)) return null;
      return needs(
        waitingFor(view).find((seat) => this.people.includes(seat)),
        view.phase,
      );
    }
    if (view.phase === 'turnCard') return needs(view.turn, 'turnCard');
    return needs(this.asking, 'look');
  }

  /** The right person has the device. */
  uncover = (): void => {
    const cover = this.shown.cover;
    if (!cover) return;
    this.open = cover.seat;
    this.asking = null;
    this.refresh();
  };

  /** Pass-and-play: a player wants to see their own cards outside their private turn. */
  askToLook = (seat: Seat): void => {
    this.asking = seat;
    this.refresh();
  };

  stopLooking = (): void => {
    this.open = null;
    this.asking = null;
    this.refresh();
  };

  private refresh(): void {
    const view = this.see();
    this.change({ view, ...this.standing(view) });
  }

  // ------------------------------------------------------------ Play

  why(action: Action): string | null {
    return whyNot(this.state, action);
  }

  act(action: Action): string | null {
    const drafting = action.type === 'putCard' || action.type === 'takeBack' || action.type === 'sluice';
    const result = applyAction(this.state, action);
    if (!result.ok) return result.reason;
    this.state = result.state;
    if (drafting) {
      // Rivals may be thinking meanwhile. Moving your own cards about must not disturb them.
      this.refresh();
      this.save();
      return null;
    }
    const privately = !this.alone && (PRIVATE[action.type] || (action.type === 'skip' && this.shown.view.phase === 'turnCard'));
    if (privately) this.open = null;
    if (this.shown.paused) this.resume();
    this.showEvents(result.events, true);
    return null;
  }

  private showEvents(events: GameEvent[], byPerson: boolean): void {
    // The table's log never holds one player's secrets, even while that player's cards are open.
    this.present(this.see(), viewEvents(events, this.you()), byPerson, this.carryOn);
    this.save();
  }

  private apply(action: Action, byPerson = false): void {
    const result = applyAction(this.state, action);
    if (!result.ok) throw new Error(result.reason);
    this.state = result.state;
    this.showEvents(result.events, byPerson);
  }

  /** Whatever comes next: an automatic step, a bot's turn, or waiting for a person. */
  private carryOn = (): void => {
    const s = this.state;
    if (s.phase === 'finished') {
      this.stopHere();
      this.writeDown();
      this.save();
      return;
    }
    const floodIsOver = (s.phase === 'omen' && s.flood > 0) || s.phase === 'scoring';
    if (floodIsOver && this.restedAfter !== s.flood) {
      this.stopHere({ resting: true, moment: null });
      return;
    }
    if (isAutomatic(s.phase)) {
      this.apply({ type: 'advance' });
      return;
    }
    const seat = this.nextBot();
    if (seat !== null) {
      const together = s.turn === null;
      this.change({ thinking: seat, moment: s.phase === 'river' ? this.shown.moment : null });
      this.clock.run(this.hurrying ? 0 : thinkingTime(!together) * pace(), () => this.botActs(seat));
      return;
    }
    this.stopHere({ moment: null });
  };

  private nextBot(): Seat | null {
    const s = this.state;
    // Offers come first: a bot that has finished talking still answers.
    const asked = s.phase === 'parley' ? s.offers.find((offer) => this.bots[offer.to]) : undefined;
    if (asked) return asked.to;
    return waitingFor(s).find((seat) => this.bots[seat]) ?? null;
  }

  private botActs(seat: Seat): void {
    const action = this.bots[seat]?.act(viewFor(this.state, seat));
    if (action) this.apply(action);
    else this.stopHere();
  }

  goOn = (): void => {
    if (!this.shown.resting) return;
    this.restedAfter = this.state.flood;
    this.change({ resting: false });
    this.carryOn();
  };

  // ------------------------------------------------------------ The record of the game

  /** Once, when the final scores are on screen. */
  private writeDown(): void {
    if (this.written) return;
    this.watch.stop();
    const { times, seconds, lookedUp } = this.watch.report();
    const { bots } = this.shown;
    const facts = { id: newId(), ended: new Date(), place: 'screen', level: this.setup.difficulty } as const;
    this.written = recordOf(viewFor(this.state, null), { ...facts, bots, times, seconds: seconds ?? 0, lookedUp });
    this.send();
  }

  /** The record as it stands, or null while the game goes on. */
  record(): Playtest | null {
    if (!this.written) return null;
    return Object.entries(this.said).reduce((record, [seat, said]) => withAnswers(record, Number(seat), said), this.written);
  }

  /** Seats that have said what they thought. */
  answered(): Seat[] {
    return Object.keys(this.said).map(Number);
  }

  answer(seat: Seat, answers: Answers): void {
    this.said = { ...this.said, [seat]: answers };
    this.save();
    this.send();
    this.change({});
  }

  /** Sends the record, unless this browser has been asked not to. */
  send(): void {
    const record = this.record();
    if (record && getSettings().sendGames) post('games', record);
  }

  // ------------------------------------------------------------ Saving

  private save(): void {
    const { setup, seed, state } = this;
    const { log, harvest } = this.ahead;
    const { written, said } = this;
    save(KEY, { format: 1, setup, seed, state, log, harvest, watch: this.watch.notes, written, said } satisfies SavedGame);
  }
}
