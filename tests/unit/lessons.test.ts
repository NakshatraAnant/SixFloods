import { districtName, RULES, TIER_COUNT } from '@game/data';
import { type Action, type GameEvent, type GameState, viewEvents, viewFor } from '@game/engine';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { harvestAfter } from '../../apps/web/src/game/session.ts';
import { LessonGame } from '../../apps/web/src/learn/lessonGame.ts';
import {
  LESSON_MINUTES,
  LESSONS,
  NEW_STEADINGS,
  nextMove,
  play,
  runOn,
  startOf,
  type Step,
  YOU,
  YOUR_STEADINGS,
} from '../../apps/web/src/learn/lessons.ts';

interface Choices {
  settle?: Action;
  /** The card used to beat the old bed. */
  bed?: number;
  /** Extra cards in the lesson where the learner plans freely. */
  plan?: Action[];
}

/** Plays every lesson as a learner would, and returns what the teacher said and how the game stood. */
function learn(choices: Choices = {}) {
  let state: GameState = startOf(0);
  let harvest: GameEvent[] = [];
  const said: string[] = [];
  const courses: number[][] = [];
  const does = (step: Step, action: Action) => {
    if (step.task.do !== 'act') throw new Error('Nothing to do here.');
    const refusal = step.task.why(action, state.secret.commits[YOU]!.cards);
    if (refusal) throw new Error(refusal);
    tell(play(state, action));
  };
  const tell = (result: { state: GameState; events: GameEvent[] }) => {
    state = result.state;
    harvest = harvestAfter(harvest, viewEvents(result.events, YOU));
    if (state.course.length === TIER_COUNT) courses[state.flood] = state.course;
  };
  for (const lesson of LESSONS) {
    if (lesson.begins) {
      state = lesson.begins();
      harvest = [];
      // The practice flood is put back, and its course with it.
      courses.length = 0;
    }
    for (const step of lesson.steps) {
      said.push(step.words(viewFor(state, YOU), harvest));
      if (step.task.do === 'act') {
        const { ends, usual } = step.task;
        if (ends === 'settle' && choices.settle) does(step, choices.settle);
        else if (ends === 'putCard' && lesson.title === 'The old bed' && choices.bed)
          does(step, { type: 'putCard', seat: YOU, tier: 1, strength: choices.bed, side: 'W' });
        else {
          if (ends === 'lock' && lesson.title === 'Levees') for (const action of choices.plan ?? []) does(step, action);
          does(step, usual);
        }
      }
      while (step.until && !step.until(state)) {
        const move = nextMove(state);
        if (!move) throw new Error(`The lesson "${lesson.title}" is stuck in ${state.phase}.`);
        tell(play(state, move));
      }
    }
  }
  return { state, said, courses };
}

const actStep = (title: string, ends: string) =>
  LESSONS.find((lesson) => lesson.title === title)!.steps.find((step) => step.task.do === 'act' && step.task.ends === ends)!;
const refuses = (title: string, ends: string, action: Action) => {
  const { task } = actStep(title, ends);
  return task.do === 'act' ? task.why(action, [null, null, null, null, null]) : null;
};

describe('the lessons', () => {
  it('teach one idea at a time, in the right order', () => {
    expect(LESSONS.map((lesson) => lesson.title)).toEqual([
      'Beside is good',
      'Under is bad',
      'Settle',
      'Commit one card',
      'Watch the river',
      'Winners pay',
      'Stilts',
      'The old bed',
      'Levees',
    ]);
  });

  it('play through with the real engine, and every sentence is whole', () => {
    const { said, state } = learn();
    expect(said.length).toBe(LESSONS.reduce((sum, lesson) => sum + lesson.steps.length, 0));
    for (const words of said) {
      expect(words).not.toMatch(/undefined|null|NaN|\[object| {2}/);
      expect(words).toMatch(/[.?]$/);
    }
    expect(state.flood).toBe(3);
    expect(state.players[YOU]!.points).toBeGreaterThan(0);
  });

  it('come out as the teacher says, whatever the learner chooses among what is offered', () => {
    for (const district of NEW_STEADINGS) {
      for (const bed of [3, 5]) {
        const { courses, said, state } = learn({ settle: { type: 'settle', seat: YOU, district }, bed });
        // Flood 1: your card turns the river off Upper Weir. Flood 2: yours beats the old bed. Flood 3: the levee holds.
        expect(courses[1]!.slice(0, 2)).toEqual([1, 1]);
        expect(courses[2]![0]).toBe(0);
        expect(courses[3]!.slice(0, 2)).toEqual([0, 1]);
        expect(said.some((words) => words.includes(`Your ${bed} beats the old bed's ${RULES.oldBedStrength}`))).toBe(true);
        expect(state.board[district]!.pieces.some((piece) => piece.owner === YOU)).toBe(true);
      }
    }
  });

  it('let the last river be planned freely, even away from the levee', () => {
    const { said } = learn({
      plan: [
        { type: 'putCard', seat: YOU, tier: 1, strength: 3, side: 'E' },
        { type: 'putCard', seat: YOU, tier: 5, strength: 1, side: 'W' },
      ],
    });
    expect(said.some((words) => words.includes('Your levee still stands, ready for the next flood.'))).toBe(true);
  });

  it('turn down what would spoil the lesson, and say why', () => {
    const push = (tier: number, strength: number, side: 'W' | 'E'): Action => ({ type: 'putCard', seat: YOU, tier, strength, side });
    expect(refuses('Commit one card', 'putCard', push(1, 2, 'E'))).toMatch(/take your 4/);
    expect(refuses('Commit one card', 'putCard', push(3, 4, 'E'))).toMatch(/Put it on tier I/);
    expect(refuses('Commit one card', 'putCard', push(1, 4, 'W'))).toMatch(/Point it east/);
    expect(refuses('Commit one card', 'putCard', { type: 'lock', seat: YOU })).toMatch(/First put your 4/);
    expect(refuses('The old bed', 'putCard', push(1, 2, 'W'))).toMatch(/need a stronger card/);
    expect(refuses('The old bed', 'putCard', push(1, 5, 'E'))).toMatch(/Point it west/);
    expect(refuses('Stilts', 'raise', { type: 'raise', seat: YOU, district: YOUR_STEADINGS[1]! })).toMatch(/Upper Weir/);
    expect(refuses('Levees', 'embank', { type: 'embank', seat: YOU, district: YOUR_STEADINGS[0]! })).toMatch(/Hollow Kiln/);
    expect(refuses('Levees', 'lock', push(2, 1, 'E'))).toMatch(/Leave tier II/);
    expect(refuses('Settle', 'settle', { type: 'settle', seat: YOU, district: 0 })).toMatch(/glowing districts/);
  });

  it('are the same game for someone who skips ahead', () => {
    let state = startOf(0);
    for (const [i, lesson] of LESSONS.entries()) {
      if (lesson.begins) state = lesson.begins();
      expect(startOf(i)).toEqual(state);
      for (const step of lesson.steps) {
        if (step.task.do === 'act') state = play(state, step.task.usual).state;
        state = runOn(state, step);
      }
    }
  });
});

describe('the lesson on screen', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  /** Does what the step asks and waits for the next one. Returns the milliseconds the game took by itself. */
  function doStep(game: LessonGame): number {
    const { task } = game.now!;
    const before = game.getPlace();
    if (task.do === 'answer') game.answer(0);
    if (task.do === 'tap') game.tap(task.district);
    else if (task.do === 'act') expect(game.act(task.usual)).toBeNull();
    else game.press();
    const began = Date.now();
    while (game.getPlace().running) vi.advanceTimersToNextTimer();
    expect(game.getPlace()).not.toEqual(before);
    return Date.now() - began;
  }

  it('goes from the first step to the last, and takes about as long as it says', () => {
    const game = new LessonGame();
    game.start();
    let show = 0;
    let words = 0;
    let asked = 0;
    while (game.now) {
      const shown = game.getShown();
      words += game.now.words(shown.view, shown.harvest).split(/\s+/).length;
      asked += game.now.task.do === 'press' ? 3 : 12;
      show += doStep(game) / 1000;
    }
    // People read new rules slowly: about 160 words a minute.
    const minutes = words / 160 + (show + asked) / 60;
    expect(minutes).toBeGreaterThan(LESSON_MINUTES - 1.5);
    expect(minutes).toBeLessThan(LESSON_MINUTES + 1.5);
  });

  it('answers a wrong tap, and moves on only after the right one', () => {
    const game = new LessonGame();
    game.start();
    doStep(game);
    game.tap(YOUR_STEADINGS[0]!);
    expect(game.getPlace()).toMatchObject({ lesson: 0, step: 1, running: false });
    expect(game.getPlace().missed).toContain(districtName(YOUR_STEADINGS[0]!));
    game.tap(YOUR_STEADINGS[1]!);
    expect(game.getPlace()).toMatchObject({ missed: null, running: true });
  });

  it('can jump to any lesson, even while the river is running', () => {
    const game = new LessonGame();
    game.start();
    game.press();
    vi.advanceTimersByTime(300);
    for (const lesson of [8, 3, 5, 0]) {
      game.goTo(lesson);
      expect(game.getPlace()).toEqual({ lesson, step: 0, running: false, answer: null, missed: null });
      vi.advanceTimersByTime(20_000);
      expect(game.getPlace().step).toBe(0);
    }
    game.goTo(LESSONS.length);
    expect(game.now).toBeNull();
  });
});
