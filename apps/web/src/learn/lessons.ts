import { count, districtAt, districtName, RULES, SIDE_NAMES, tierName, type DistrictId, type Side, type WorksActionId } from '@game/data';
import {
  applyAction,
  createGame,
  isAutomatic,
  waitingFor,
  type Action,
  type CommittedCard,
  type GameEvent,
  type GameState,
  type PlayerView,
  type Seat,
} from '@game/engine';

/**
 * The lessons are one real game, played by the real engine with a fixed seed. The rivals follow a script,
 * so the river always does what a lesson is about, whatever the learner chooses among what is offered.
 */

/** Goes up when a change to the script makes places saved in browsers useless. */
export const SCRIPT_VERSION = 1;

/** Roughly how long the lessons take, reading included. A test works it out again from the words and the show. */
export const LESSON_MINUTES = 8;

export const YOU: Seat = 0;
const MIRA: Seat = 1;
const JOEL: Seat = 2;
const ASHA: Seat = 3;

const UPPER_WEIR = districtAt(1, 0);
const BELLWETHER = districtAt(1, 1);
const HOLLOW_KILN = districtAt(2, 0);
const TERN_MARKET = districtAt(2, 1);
const SEDGE_GATE = districtAt(2, 2);
const OLD_ROPEWALK = districtAt(3, 0);
const LANTERN_BAR = districtAt(3, 1);
const HERON_STAIR = districtAt(3, 3);
const CLAY_PITS = districtAt(4, 3);
const LONG_REED = districtAt(4, 4);
const BROKEN_QUAY = districtAt(5, 1);
const DRUM_MOUTH = districtAt(5, 3);
const EEL_MOUTH = districtAt(5, 4);

/** The learner's two opening steadings. */
export const YOUR_STEADINGS: readonly DistrictId[] = [UPPER_WEIR, HOLLOW_KILN];
/** Where a new steading is offered: near the middle, and never under the river in these floods. */
export const NEW_STEADINGS: readonly DistrictId[] = [SEDGE_GATE, HERON_STAIR, CLAY_PITS];
/** The card for the first push, one stronger than the rival's. */
const FIRST_CARD = 4;
const JOELS_CARD = FIRST_CARD - 1;

// ---------------------------------------------------------------- What the learner is asked to do

export type Task =
  /** Read, then press. */
  | { do: 'press'; button: string }
  /** Find a district on the board. */
  | { do: 'tap'; district: DistrictId; missed: (district: DistrictId) => string }
  /** Answer a question. Every answer is explained. */
  | { do: 'answer'; choices: { label: string; reply: string }[]; button: string }
  /** Do something in the game, with the controls every game has. */
  | {
      do: 'act';
      /** The Works actions on show. */
      offer?: WorksActionId[];
      /** Why this lesson will not take an action the rules allow, or null if it will. */
      why: (action: Action, plan: (CommittedCard | null)[]) => string | null;
      /** The kind of action that completes the step. */
      ends: Action['type'];
      /** What someone who skips the lesson is taken to have done. */
      usual: Action;
    };

export interface Step {
  words: (view: PlayerView, harvest: GameEvent[]) => string;
  task: Task;
  /** Then the game runs by itself until this is true. Without it the next step follows at once. */
  until?: (state: GameState) => boolean;
}

export interface Lesson {
  title: string;
  /** For a lesson that starts from a board of its own. */
  begins?: () => GameState;
  /** Leaves out of the usual panels what no lesson has explained yet. */
  simple?: boolean;
  steps: Step[];
}

// ---------------------------------------------------------------- The rivals

type Push = [tier: number, strength: number, side: Side];
interface Turn {
  works: Action;
  pushes: Push[];
}

const gather = (seat: Seat): Action => ({ type: 'gather', seat, take: 'grain' });
const settle = (seat: Seat, district: DistrictId): Action => ({ type: 'settle', seat, district });

/** What each rival does in each flood of the lessons. */
const RIVALS: Record<number, Record<Seat, Turn>> = {
  1: {
    [MIRA]: { works: gather(MIRA), pushes: [[4, 2, 'W']] },
    [JOEL]: {
      works: settle(JOEL, EEL_MOUTH),
      pushes: [
        [1, JOELS_CARD, 'W'],
        [4, 2, 'E'],
      ],
    },
    [ASHA]: {
      works: settle(ASHA, HERON_STAIR),
      pushes: [
        [3, 2, 'E'],
        [4, 1, 'W'],
        [5, 1, 'W'],
      ],
    },
  },
  2: {
    [MIRA]: { works: settle(MIRA, OLD_ROPEWALK), pushes: [[3, 2, 'W']] },
    [JOEL]: {
      works: gather(JOEL),
      pushes: [
        [4, 1, 'E'],
        [5, 4, 'E'],
      ],
    },
    [ASHA]: { works: gather(ASHA), pushes: [[4, 2, 'W']] },
  },
  3: {
    [MIRA]: { works: { type: 'raise', seat: MIRA, district: CLAY_PITS }, pushes: [[3, 1, 'W']] },
    [JOEL]: { works: settle(JOEL, TERN_MARKET), pushes: [[2, 3, 'W']] },
    [ASHA]: { works: settle(ASHA, BROKEN_QUAY), pushes: [[5, 3, 'W']] },
  },
};

/** The practice flood: over one of the learner's steadings and past the other. */
const PRACTICE: Record<Seat, Push[]> = { [JOEL]: [[2, 2, 'E']], [ASHA]: [[3, 2, 'E']] };

function commitment(seat: Seat, pushes: Push[]): Action {
  const cards: (CommittedCard | null)[] = [null, null, null, null, null];
  for (const [tier, strength, side] of pushes) cards[tier - 1] = { strength, side };
  return { type: 'commit', seat, cards, sluice: null };
}

/** The next thing that happens without the learner, or null when it is the learner's move. */
export function nextMove(state: GameState): Action | null {
  if (isAutomatic(state.phase)) return { type: 'advance' };
  const waiting = waitingFor(state);
  if (state.phase === 'parley') return { type: 'ready', seat: waiting[0]!, ready: true };
  const seat = waiting.find((s) => s !== YOU);
  if (seat === undefined) return null;
  const turn = RIVALS[state.flood]?.[seat];
  if (!turn) return null;
  return state.phase === 'works' ? turn.works : commitment(seat, turn.pushes);
}

// ---------------------------------------------------------------- The two boards

const SEED = 'lessons-648';
/** In the order they are placed: once round the table, then back again. */
const OPENING: DistrictId[] = [UPPER_WEIR, SEDGE_GATE, BELLWETHER, LANTERN_BAR, DRUM_MOUTH, LONG_REED, CLAY_PITS, HOLLOW_KILN];

export function play(state: GameState, action: Action): { state: GameState; events: GameEvent[] } {
  const result = applyAction(state, action);
  if (!result.ok) throw new Error(result.reason);
  return result;
}

/** The lessons' game, with every opening steading placed. */
function newBoard(): GameState {
  let state = createGame(
    {
      players: [
        { name: 'You', house: 'ishel' },
        { name: 'Mira', house: 'kesh' },
        { name: 'Joel', house: 'varrun' },
        { name: 'Asha', house: 'suvan' },
      ],
      mode: 'first-flood',
      housePowers: false,
      shortWorks: true,
      firstPlayer: YOU,
    },
    SEED,
  );
  for (const district of OPENING) state = play(state, { type: 'place', seat: state.turn!, district }).state;
  return state;
}

/** The same board, with the river about to run. */
function practiceBoard(): GameState {
  let state = play(newBoard(), { type: 'advance' }).state;
  while (state.phase === 'works') state = play(state, gather(state.turn!)).state;
  while (state.phase === 'parley') state = play(state, nextMove(state)!).state;
  for (const seat of [YOU, MIRA, JOEL, ASHA]) state = play(state, commitment(seat, PRACTICE[seat] ?? [])).state;
  return state;
}

// ---------------------------------------------------------------- The lessons

const r = RULES;
const inTheRiver = (tiers: number) => (state: GameState) => state.course.length >= tiers;
const phase = (wanted: GameState['phase']) => (state: GameState) => state.phase === wanted;
const yourTurn = (state: GameState) => state.phase === 'works' && state.turn === YOU;
const floodOver = (state: GameState) => state.phase === 'omen' || state.phase === 'discard';
const harvestDue = phase('beside');
const cardsDue = phase('commit');
const riverDue = phase('river');

const sumOf = (events: GameEvent[], amount: (event: GameEvent) => number) => events.reduce((sum, event) => sum + amount(event), 0);
const yourGrain = (events: GameEvent[]) => sumOf(events, (e) => (e.type === 'grain' && e.seat === YOU ? e.amount : 0));
const yourPoints = (events: GameEvent[]) =>
  sumOf(events, (e) => ((e.type === 'stilthouseScored' || e.type === 'steadingLost') && e.seat === YOU ? e.points : 0));

const inOne = (district: DistrictId, instead: string) => (action: Action) =>
  'district' in action && action.district === district ? null : instead;

/** Only this card, on tier I, pointing this way. */
const firstPush = (action: Action): string | null => {
  if (action.type === 'lock') return `First put your ${FIRST_CARD} on ${tierName(1)}, pointing ${SIDE_NAMES.E}.`;
  if (action.type !== 'putCard') return 'Not in this lesson.';
  if (action.strength !== FIRST_CARD) return `Keep that one. For this lesson, take your ${FIRST_CARD}.`;
  if (action.tier !== 1) return `Not there. Put it on ${tierName(1)}, where the river leaves the Head.`;
  if (action.side !== 'E') return `West is where your steadings are. Point it ${SIDE_NAMES.E}, to push the river away.`;
  return null;
};

/** Something stronger than the old bed, on tier I, pointing west. */
const beatTheBed = (action: Action, plan: (CommittedCard | null)[]): string | null => {
  if (action.type === 'lock')
    return plan[0] ? null : `First put a card stronger than ${r.oldBedStrength} on ${tierName(1)}, pointing west.`;
  if (action.type === 'takeBack') return null;
  if (action.type !== 'putCard') return 'Not in this lesson.';
  if (action.tier !== 1) return `Only ${tierName(1)} in this lesson.`;
  if (action.side !== 'W') return `The old bed already pulls ${SIDE_NAMES.E}. Point it west, towards ${districtName(UPPER_WEIR)}.`;
  if (action.strength <= r.oldBedStrength) return `The old bed pulls with ${r.oldBedStrength}. You need a stronger card than that.`;
  return null;
};

const LEAVE_IT = `Leave ${tierName(2)} to your levee this time.`;

export const LESSONS: Lesson[] = [
  {
    title: 'Beside is good',
    begins: practiceBoard,
    simple: true,
    steps: [
      {
        words: () =>
          `This is the delta. A river starts at the Head, at the top, and runs down five tiers of land to the sea. The two orange houses are your steadings, in ${districtName(UPPER_WEIR)} and ${districtName(HOLLOW_KILN)}. Watch one practice flood.`,
        task: { do: 'press', button: 'Let the river run' },
        until: harvestDue,
      },
      {
        words: () =>
          'The river has run through one district in each tier. The land next to it, on either side, is beside the river. Tap your steading that is beside it.',
        task: {
          do: 'tap',
          district: HOLLOW_KILN,
          missed: (district) =>
            district === UPPER_WEIR
              ? `The river runs right through ${districtName(UPPER_WEIR)}. Look for your steading next to the water.`
              : `That one is not yours. Your orange houses are in ${districtName(UPPER_WEIR)} and ${districtName(HOLLOW_KILN)}.`,
        },
        until: phase('under'),
      },
      {
        words: () => `Beside is good. ${districtName(HOLLOW_KILN)} took ${r.besideGrain} grain, and grain pays for everything you build.`,
        task: { do: 'press', button: 'Next' },
      },
    ],
  },
  {
    title: 'Under is bad',
    simple: true,
    steps: [
      {
        words: () => 'Now the land the river ran through. Tap your steading that is under it.',
        task: {
          do: 'tap',
          district: UPPER_WEIR,
          missed: (district) =>
            district === HOLLOW_KILN
              ? `${districtName(HOLLOW_KILN)} is beside the river, and dry. Which one is under it?`
              : `That one is not yours. Look in ${districtName(UPPER_WEIR)}.`,
        },
        until: floodOver,
      },
      {
        words: () =>
          `Under is bad. The flood took that steading, and all you get is ${count(r.lostSteadingPoints, 'point')}. That was only practice, so let us put everything back.`,
        task: { do: 'press', button: 'Put everything back' },
      },
    ],
  },
  {
    title: 'Settle',
    begins: newBoard,
    simple: true,
    steps: [
      {
        words: () =>
          `Now the real game, against Mira, Joel and Asha. Every flood begins with an omen, which names the wind. Then everyone takes ${r.incomeGrain} grain and draws ${r.drawPerFlood} cards.`,
        task: { do: 'press', button: 'Begin the first flood' },
        until: yourTurn,
      },
      {
        words: () =>
          `Build another steading, so that more of your land can lie beside the river. It costs ${r.settleBaseCost} grain here. Press Settle, then choose a glowing district.`,
        task: {
          do: 'act',
          offer: ['settle'],
          why: (action) =>
            action.type === 'settle' && NEW_STEADINGS.includes(action.district)
              ? null
              : 'For this lesson, choose one of the glowing districts.',
          ends: 'settle',
          usual: settle(YOU, HERON_STAIR),
        },
        until: cardsDue,
      },
    ],
  },
  {
    title: 'Commit one card',
    simple: true,
    steps: [
      {
        words: () =>
          `Now everyone pushes the river, in secret. The dotted line shows where it runs if nobody pushes: over both your first steadings. Take your ${FIRST_CARD}, and put it on ${tierName(1)} pointing east.`,
        task: {
          do: 'act',
          why: firstPush,
          ends: 'putCard',
          usual: { type: 'putCard', seat: YOU, tier: 1, strength: FIRST_CARD, side: 'E' },
        },
      },
      {
        words: () =>
          'See how the dotted line has moved. With your push, the river would run beside both of them. Nobody else can see your card. Lock it in.',
        task: {
          do: 'act',
          why: (action) => (action.type === 'lock' ? null : 'Your card is where it should be. Lock it in.'),
          ends: 'lock',
          usual: { type: 'lock', seat: YOU },
        },
        until: riverDue,
      },
    ],
  },
  {
    title: 'Watch the river',
    simple: true,
    steps: [
      {
        words: () =>
          'Everyone has locked. The cards are turned over one tier at a time, from the top. Add up the pushes west, add up the pushes east, and the higher total turns the river.',
        task: { do: 'press', button: `Turn over ${tierName(1)}` },
        until: inTheRiver(1),
      },
      {
        words: () =>
          `Joel pushed west with ${JOELS_CARD}. You pushed east with ${FIRST_CARD}. East is stronger, so the river runs beside ${districtName(UPPER_WEIR)}, not over it.`,
        task: { do: 'press', button: `Turn over ${tierName(2)}` },
        until: inTheRiver(2),
      },
      {
        words: () => `Nobody pushed on ${tierName(2)}. When both sides are level, the wind decides, and this flood it blows west.`,
        task: { do: 'press', button: 'Let it run to the sea' },
        until: harvestDue,
      },
    ],
  },
  {
    title: 'Winners pay',
    steps: [
      {
        words: () => `The river has reached the sea. Your ${FIRST_CARD} pointed the way the river went. What happens to that card now?`,
        task: {
          do: 'answer',
          choices: [
            {
              label: 'It is spent',
              reply: `Yes. Winners pay: every card that pointed the way the river went is spent. Losers keep: Joel's ${JOELS_CARD} goes back to Joel's hand.`,
            },
            {
              label: 'It comes back',
              reply: `Not this time. Winners pay: every card that pointed the way the river went is spent. Losers keep: Joel's ${JOELS_CARD} goes back to Joel's hand.`,
            },
          ],
          button: 'Bring in the Harvest',
        },
        until: floodOver,
      },
      {
        words: (_, harvest) =>
          `Your land beside the river brought you ${yourGrain(harvest)} grain. The river also left silt, the gold dots. Land with silt pays more, and costs more to settle.`,
        task: { do: 'press', button: 'Begin the second flood' },
        until: yourTurn,
      },
    ],
  },
  {
    title: 'Stilts',
    steps: [
      {
        words: () =>
          `Land under the river is lost, unless you build on stilts. For ${r.raiseCost} grain, a steading becomes a stilthouse. Under the river it stays put and scores ${r.stilthousePoints} points, plus the silt. Press Raise, then choose ${districtName(UPPER_WEIR)}.`,
        task: {
          do: 'act',
          offer: ['raise'],
          why: inOne(UPPER_WEIR, `For this lesson, raise your steading in ${districtName(UPPER_WEIR)}.`),
          ends: 'raise',
          usual: { type: 'raise', seat: YOU, district: UPPER_WEIR },
        },
        until: cardsDue,
      },
    ],
  },
  {
    title: 'The old bed',
    steps: [
      {
        words: () =>
          `Now you want the river over ${districtName(UPPER_WEIR)}. But water likes its old bed. Last flood it went east from the Head, so it is pulled east again, with strength ${r.oldBedStrength}. Put a stronger card on ${tierName(1)}, pointing west.`,
        task: {
          do: 'act',
          why: beatTheBed,
          ends: 'putCard',
          usual: { type: 'putCard', seat: YOU, tier: 1, strength: r.oldBedStrength + 1, side: 'W' },
        },
      },
      {
        words: (view) => {
          const strength = view.own?.commit.cards[0]?.strength ?? 0;
          const least = r.oldBedStrength + 1;
          if (strength === 0) return `Put a card stronger than ${r.oldBedStrength} on ${tierName(1)}, pointing west. Then lock it in.`;
          return strength > least
            ? `A ${strength} will do it, but a ${least} is enough, and winners pay. Take your ${least} instead if you would rather keep the ${strength}. Then lock it in.`
            : `${strength} beats ${r.oldBedStrength}, with nothing wasted. Lock it in.`;
        },
        task: { do: 'act', why: beatTheBed, ends: 'lock', usual: { type: 'lock', seat: YOU } },
        until: riverDue,
      },
      {
        words: () => 'Everyone has locked. Let us see whether the river leaves its old bed.',
        task: { do: 'press', button: `Turn over ${tierName(1)}` },
        until: inTheRiver(1),
      },
      {
        words: (view) => {
          const push = view.reveals.find((reveal) => reveal.flood === 2 && reveal.tier === 1)?.west.total ?? 0;
          return `Your ${push} beats the old bed's ${r.oldBedStrength}. The river turns west, under your stilthouse.`;
        },
        task: { do: 'press', button: 'Let it run to the sea' },
        until: floodOver,
      },
      {
        words: (_, harvest) =>
          `Your stilthouse scored ${yourPoints(harvest)} points, and it is still standing. That is the heart of the game: steadings beside the river, stilts under it.`,
        task: { do: 'press', button: 'Begin the third flood' },
        until: yourTurn,
      },
    ],
  },
  {
    title: 'Levees',
    steps: [
      {
        words: () =>
          `Joel has just settled in ${districtName(TERN_MARKET)}, and will want to push the river off it. The only other way is over your steading in ${districtName(HOLLOW_KILN)}.`,
        task: { do: 'press', button: 'Next' },
      },
      {
        words: () =>
          `Build a levee there for ${r.embankCost} grain. It pushes the river away with strength ${r.leveeStrength}. If the river comes all the same, it saves the steadings there once. Press Embank, then choose ${districtName(HOLLOW_KILN)}.`,
        task: {
          do: 'act',
          offer: ['embank'],
          why: inOne(HOLLOW_KILN, `For this lesson, build it in ${districtName(HOLLOW_KILN)}.`),
          ends: 'embank',
          usual: { type: 'embank', seat: YOU, district: HOLLOW_KILN },
        },
        until: cardsDue,
      },
      {
        words: () =>
          `Now plan the river yourself. Put cards on any tiers you like, or on none, then lock. Only leave ${tierName(2)} alone, so that you can see your levee work.`,
        task: {
          do: 'act',
          why: (action) => (action.type === 'putCard' && action.tier === 2 ? LEAVE_IT : null),
          ends: 'lock',
          usual: { type: 'lock', seat: YOU },
        },
        until: riverDue,
      },
      {
        words: () => 'All locked. Will the levee hold?',
        task: { do: 'press', button: 'Turn over the cards' },
        until: inTheRiver(2),
      },
      {
        words: (view) => {
          const reveal = view.reveals.find((each) => each.flood === 3 && each.tier === 2);
          const levee = reveal?.east.parts.find((part) => part.kind === 'levee');
          if (!reveal || !levee) {
            return `The river went to ${districtName(BELLWETHER)}, and from there it cannot reach ${districtName(HOLLOW_KILN)}. Your levee still stands, ready for the next flood.`;
          }
          return `Joel pushed west with ${reveal.west.total}. The old bed and your levee pushed east with ${reveal.east.total} together. ${districtName(HOLLOW_KILN)} stays dry, and the levee still stands.`;
        },
        task: { do: 'press', button: 'Let it run to the sea' },
        until: floodOver,
      },
      {
        words: (view, harvest) => {
          const [points, grain] = [yourPoints(harvest), yourGrain(harvest)];
          return `This Harvest brought you ${count(points, 'point')} and ${grain} grain. You have ${count(view.players[YOU]!.points, 'point')} in all. That is everything you need to play.`;
        },
        task: { do: 'press', button: 'Finish' },
      },
    ],
  },
];

// ---------------------------------------------------------------- Skipping

/** Runs the game on without the learner until the step is over. */
export function runOn(state: GameState, step: Step): GameState {
  let now = state;
  while (step.until && !step.until(now)) {
    const move = nextMove(now);
    if (!move) throw new Error('The lesson waits for the learner where it should run by itself.');
    now = play(now, move).state;
  }
  return now;
}

/** The game as a lesson finds it, for someone who skips straight there. */
export function startOf(lesson: number): GameState {
  let state = LESSONS[0]!.begins!();
  for (const [i, { begins, steps }] of LESSONS.entries()) {
    if (begins) state = begins();
    if (i === lesson) break;
    for (const step of steps) {
      if (step.task.do === 'act') state = play(state, step.task.usual).state;
      state = runOn(state, step);
    }
  }
  return state;
}
