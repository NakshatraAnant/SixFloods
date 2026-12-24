import { legalInView, nextInt, seedRng, shuffle, type Action, type PlayerView, type RngState } from '@game/engine';
import { chooseCommit, chooseTurn, randomCommit } from './commit.ts';
import { answerOffer, proposeDeal, wantsToDeal } from './parley.ts';
import { SKILLS, STYLES, TEMPERAMENTS, type Difficulty, type Skill, type Style, type Temperament } from './styles.ts';
import { chooseAction } from './works.ts';

export interface BotOptions {
  style: Style;
  difficulty: Difficulty;
  seed: string | number;
  /** Changes parts of the style's temperament. For experiments in the simulator. */
  temperament?: Partial<Temperament>;
  skill?: Partial<Skill>;
}

/** A computer player. It is handed only what its seat may legally see. */
export interface Bot {
  readonly style: Style;
  readonly difficulty: Difficulty;
  /** Its next action, or null when the game is not waiting for it. */
  act(view: PlayerView): Action | null;
}

export function createBot(options: BotOptions): Bot {
  const { style, difficulty } = options;
  const rng = seedRng(options.seed);
  const skill: Skill = { ...SKILLS[difficulty], ...options.skill };
  const temperament: Temperament = { ...TEMPERAMENTS[style === 'random' ? 'strategist' : style], ...options.temperament };
  /** The last flood in which this bot thought about proposing a deal. */
  let dealtIn = 0;

  const actRandomly = (view: PlayerView, seat: number): Action | null => {
    if (view.phase === 'parley') {
      const offer = view.offers.find((o) => o.to === seat);
      if (offer) {
        const answers = legalInView(view).filter((a) => a.type === 'answer' && a.offer === offer.id);
        return answers[nextInt(rng, answers.length)] ?? null;
      }
      return view.ready[seat] ? null : { type: 'ready', seat, ready: true };
    }
    if (view.phase === 'commit') return view.ready[seat] ? null : randomCommit(view, rng);
    return pickAny(legalInView(view), rng);
  };

  return {
    style,
    difficulty,
    act(view) {
      const seat = view.viewer;
      if (seat === null) return null;
      if (view.turn !== null && view.turn !== seat) return null;
      if (style === 'random') return actRandomly(view, seat);
      const t = temperament;
      switch (view.phase) {
        case 'setup':
        case 'works':
        case 'slide':
        case 'freeLevee':
          return chooseAction(view, t, skill, rng);
        case 'parley': {
          const offer = view.offers.find((o) => o.to === seat);
          if (offer) return answerOffer(view, offer, t, skill, rng);
          if (dealtIn !== view.flood && !view.ready[seat]) {
            dealtIn = view.flood;
            const deal = wantsToDeal(t, rng) ? proposeDeal(view, t, rng) : null;
            if (deal) return deal;
          }
          return view.ready[seat] ? null : { type: 'ready', seat, ready: true };
        }
        case 'commit':
          return view.ready[seat] ? null : chooseCommit(view, t, skill, rng);
        case 'turnCard':
          return chooseTurn(view, t);
        case 'discard': {
          if (view.ready[seat] || !view.own) return null;
          const excess = view.own.hand.length - view.rules.handLimit;
          return { type: 'discard', seat, cards: [...view.own.hand].sort((a, b) => a - b).slice(0, excess) };
        }
        default:
          return null;
      }
    },
  };
}

function pickAny(actions: Action[], rng: RngState): Action | null {
  return actions[nextInt(rng, actions.length)] ?? null;
}

/** Characters for the computer's seats. Hard bots all think like the strategist. */
export function chooseStyles(count: number, difficulty: Difficulty, seed: string | number): Style[] {
  if (difficulty === 'hard') return Array<Style>(count).fill('strategist');
  const rng = seedRng(`styles-${seed}`);
  const planners = STYLES.filter((style) => style !== 'random');
  const styles: Style[] = [];
  while (styles.length < count) styles.push(...shuffle(rng, [...planners]));
  return styles.slice(0, count);
}
