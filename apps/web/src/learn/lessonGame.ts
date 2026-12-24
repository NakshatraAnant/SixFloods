import type { DistrictId } from '@game/data';
import { viewEvents, viewFor, whyNot, type Action, type GameEvent, type GameState, type Seat } from '@game/engine';
import type { LogLine } from '../game/log.ts';
import { GameSession, type Shown } from '../game/session.ts';
import { pace } from '../settings.ts';
import { readSaved, save } from '../store.ts';
import { LESSONS, nextMove, play, SCRIPT_VERSION, startOf, type Step, YOU } from './lessons.ts';

/** How far the learner has got. */
export interface Place {
  lesson: number;
  step: number;
  /** The learner has done their part, and the game is running by itself. */
  running: boolean;
  /** Which answer was given to a question. */
  answer: number | null;
  /** Why the last tap was not the right one. */
  missed: string | null;
}

interface SavedLessons {
  script: number;
  place: Place;
  state: GameState;
  log: LogLine[];
  harvest: GameEvent[];
}

const KEY = 'lessons';
const START: Place = { lesson: 0, step: 0, running: false, answer: null, missed: null };
/** Before anyone has heard of cards, the river simply runs. */
const PRACTICE_BEATS = [40, 40, 40, 620];
/** How long a rival thinks, in milliseconds at normal speed. */
const RIVAL_THINKS = 650;

function savedLessons(): SavedLessons | null {
  const saved = readSaved<SavedLessons>(KEY);
  return saved?.script === SCRIPT_VERSION && saved.state?.secret ? saved : null;
}

/** The lesson someone stopped in, or null if they have not begun or have finished. */
export function lessonLeftAt(): number | null {
  const place = savedLessons()?.place;
  const begun = place && (place.lesson > 0 || place.step > 0 || place.running);
  return begun && place.lesson < LESSONS.length ? place.lesson : null;
}

/** The guided game: the real engine and the real controls, with a script for what happens in between. */
export class LessonGame extends GameSession {
  private state: GameState;
  private place: Place;

  constructor() {
    super();
    const saved = savedLessons();
    this.place = saved?.place ?? START;
    this.state = saved?.state ?? startOf(0);
    this.shown = {
      view: viewFor(this.state, YOU),
      seat: null,
      cover: null,
      open: null,
      people: [YOU],
      bots: this.state.players.flatMap((_, seat) => (seat === YOU ? [] : [seat])),
      thinking: null,
      moment: null,
      log: saved?.log ?? [],
      harvest: saved?.harvest ?? [],
      paused: false,
      resting: false,
      sending: false,
    };
    this.shown = { ...this.shown, ...this.standing() };
    this.resumeFrom(this.shown.log, this.shown.harvest);
  }

  /** Begins, or carries on after the page was closed. */
  start(): void {
    if (this.place.running) this.clock.run(200, this.carryOn);
  }

  getPlace = (): Place => this.place;

  /** The step the learner is on, or null once the lessons are over. */
  get now(): Step | null {
    return LESSONS[this.place.lesson]?.steps[this.place.step] ?? null;
  }

  protected you(): Seat {
    return YOU;
  }

  protected standing(): Pick<Shown, 'seat' | 'cover' | 'open'> {
    const acting = !this.place.running && this.now?.task.do === 'act';
    return { seat: acting ? YOU : null, cover: null, open: null };
  }

  protected override beats(events: GameEvent[], byPerson: boolean): number[] {
    const practising = LESSONS[this.place.lesson]?.simple && this.place.lesson < 2;
    return practising && events.some((event) => event.type === 'tierResolved') ? PRACTICE_BEATS : super.beats(events, byPerson);
  }

  /** Changes the place and everything on screen that depends on it, in one go. */
  private go(patch: Partial<Place>, also: Partial<Shown> = {}): void {
    this.place = { ...this.place, ...patch };
    this.change({ ...this.standing(), ...also });
  }

  // ------------------------------------------------------------ What the learner does

  why(action: Action): string | null {
    const refusal = whyNot(this.state, action);
    if (refusal) return refusal;
    const task = this.now?.task;
    if (this.place.running || task?.do !== 'act') return 'Wait for the next step.';
    return task.why(action, this.state.secret.commits[YOU]!.cards);
  }

  act(action: Action): string | null {
    const refusal = this.why(action);
    const task = this.now?.task;
    if (refusal || task?.do !== 'act') return refusal ?? 'Wait for the next step.';
    const { state, events } = play(this.state, action);
    this.state = state;
    const drafting = action.type === 'putCard' || action.type === 'takeBack';
    if (drafting) this.change({ view: viewFor(state, YOU) });
    if (action.type !== task.ends) {
      this.save();
      return null;
    }
    if (drafting) {
      this.carryOn();
      return null;
    }
    this.place = { ...this.place, running: true };
    this.showEvents(events, true);
    return null;
  }

  /** The button under the teacher's words. */
  press = (): void => {
    const task = this.now?.task;
    if (this.place.running || !task || task.do === 'act' || task.do === 'tap') return;
    if (task.do === 'answer' && this.place.answer === null) return;
    this.runOn();
  };

  tap = (district: DistrictId): void => {
    const task = this.now?.task;
    if (this.place.running || task?.do !== 'tap') return;
    if (district === task.district) this.runOn();
    else this.go({ missed: task.missed(district) });
  };

  answer = (choice: number): void => {
    if (this.now?.task.do !== 'answer') return;
    this.go({ answer: choice });
    this.save();
  };

  // ------------------------------------------------------------ The game by itself

  private runOn(): void {
    this.go({ running: true, missed: null });
    this.carryOn();
  }

  private showEvents(events: GameEvent[], byPerson: boolean): void {
    this.present(viewFor(this.state, YOU), viewEvents(events, YOU), byPerson, this.carryOn);
    this.save();
  }

  private carryOn = (): void => {
    const { now, state } = this;
    if (!now) return;
    if (!now.until || now.until(state)) {
      this.nextStep();
      return;
    }
    if (state.phase === 'parley') {
      // Nobody here has anything to say, so talking is over at once.
      const events: GameEvent[] = [];
      while (this.state.phase === 'parley') events.push(...this.move());
      this.showEvents(events, false);
      return;
    }
    const rival = state.phase === 'works' ? state.turn : null;
    if (rival !== null) {
      this.change({ thinking: rival });
      this.clock.run(this.hurrying ? 0 : RIVAL_THINKS * pace(), () => this.showEvents(this.move(), false));
      return;
    }
    this.showEvents(this.move(), false);
  };

  /** Makes the next scripted or automatic move. */
  private move(): GameEvent[] {
    const action = nextMove(this.state);
    if (!action) throw new Error('The lesson waits for the learner where it should run by itself.');
    const { state, events } = play(this.state, action);
    this.state = state;
    return events;
  }

  private nextStep(): void {
    const { lesson, step } = this.place;
    const last = step + 1 >= (LESSONS[lesson]?.steps.length ?? 0);
    if (last) this.open(lesson + 1, false);
    else {
      this.place = { ...START, lesson, step: step + 1 };
      // The last tier stays on the table while the learner reads about it.
      this.stopHere({ ...this.standing(), moment: null });
    }
    this.save();
  }

  /** Opens a lesson. Anyone who jumps there finds the game as if every lesson before it had been done. */
  private open(lesson: number, jump: boolean): void {
    const begins = LESSONS[lesson]?.begins;
    this.place = { ...START, lesson };
    if (jump) this.state = startOf(lesson);
    else if (begins) this.state = begins();
    if (jump || begins) this.resumeFrom([], []);
    this.stopHere({ ...this.standing(), view: viewFor(this.state, YOU), moment: null, ...this.ahead });
  }

  /** Goes straight to a lesson, forwards or back. */
  goTo = (lesson: number): void => {
    this.close();
    this.clock.resume();
    this.change({ paused: false });
    this.open(lesson, true);
    this.save();
  };

  goOn = (): void => {
    // The lessons have their own button for this.
  };

  private save(): void {
    const { place, state } = this;
    save(KEY, { script: SCRIPT_VERSION, place, state, ...this.ahead } satisfies SavedLessons);
  }
}
