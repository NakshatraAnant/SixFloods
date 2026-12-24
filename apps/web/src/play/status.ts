import { count, HOUSES, OMENS, SIDE_NAMES, tierName } from '@game/data';
import { describeEvent, type GameEvent, type Phase, type Telling } from '@game/engine';
import type { Shown } from '../game/session.ts';

/** The six steps of a flood, as the band along the top shows them. */
export const STEPS = ['Omen', 'Works', 'Parley', 'Commit', 'River', 'Harvest'] as const;

const STEP_OF: Partial<Record<Phase, number>> = {
  omen: 0,
  works: 1,
  slide: 1,
  freeLevee: 1,
  parley: 2,
  commit: 3,
  river: 4,
  turnCard: 4,
  beside: 5,
  under: 5,
  silt: 5,
  discard: 5,
};

export function stepOf(shown: Shown): number | null {
  if (shown.resting) return 5;
  const { phase, flood } = shown.view;
  if (flood === 0 || phase === 'scoring' || phase === 'finished') return null;
  return STEP_OF[phase] ?? null;
}

/** The part of the rulebook that covers what is on screen. */
const RULE_OF: Record<Phase, string> = {
  setup: 'setup',
  omen: 'omen',
  works: 'works',
  slide: 'after-works',
  freeLevee: 'after-works',
  parley: 'parley',
  commit: 'commit',
  river: 'river',
  turnCard: 'houses',
  beside: 'harvest',
  under: 'beside',
  silt: 'under',
  discard: 'hand-limit',
  scoring: 'end',
  finished: 'end',
};

export function ruleFor({ view, moment, resting }: Shown): string {
  if (resting) return 'harvest';
  return moment?.events.some((event) => event.type === 'floodBegan') ? 'omen' : RULE_OF[view.phase];
}

const ORDINALS = ['First', 'Second', 'Third', 'Fourth'];

export interface Headline {
  title: string;
  detail: string;
}

/** The three questions: what is happening, whose turn it is, and what can be done now. */
export function headline(shown: Shown, telling: Telling): Headline {
  const { view, seat, moment, thinking } = shown;
  const you = telling.you ?? null;
  const name = (s: number) => telling.names[s] ?? '';
  const yours = seat !== null;
  const turnTitle = (s: number) => (s === you ? 'Your turn' : `${name(s)}'s turn`);

  if (shown.resting) {
    return view.phase === 'scoring'
      ? { title: 'The last flood is over', detail: 'See what the river brought, then count the final scores.' }
      : { title: `Flood ${view.flood} is over`, detail: 'See what the river brought. Its course is now the old bed.' };
  }

  switch (view.phase) {
    case 'setup': {
      const round = Math.floor(view.turnCount / view.players.length);
      const which = `${ORDINALS[round]} of ${count(view.rules.openingSteadings, 'opening steading')}`;
      if (yours) return { title: turnTitle(seat), detail: `${which}. Choose any district with a free slot. It costs nothing.` };
      return { title: view.turn === null ? 'Ready to begin' : `${name(view.turn)} is choosing a place`, detail: `${which}.` };
    }
    case 'omen':
      return {
        title: view.flood === 0 ? 'The first flood is coming' : `Flood ${view.flood} is over`,
        detail: 'The next omen is about to be turned.',
      };
    case 'works': {
      const omen = moment?.events.find((e): e is Extract<GameEvent, { type: 'floodBegan' }> => e.type === 'floodBegan');
      if (omen)
        return {
          title: `Flood ${omen.flood}${omen.lastFlood ? ', the last' : ''}: ${OMENS[omen.omen].name}`,
          detail: OMENS[omen.omen].text(view.rules),
        };
      const rounds = view.config.worksRounds;
      const round = Math.floor(view.turnCount / view.players.length);
      const which = rounds > 1 ? `${ORDINALS[round]} of ${rounds} actions this flood.` : 'One action this flood.';
      if (yours) return { title: turnTitle(seat), detail: `${which} Choose what to do.` };
      const told = moment ? lastLine(moment.events, telling) : null;
      if (told) return { title: told, detail: which };
      const turn = thinking ?? view.turn;
      return { title: turn === null ? 'Works' : `${name(turn)} is choosing`, detail: which };
    }
    case 'slide':
      if (yours)
        return {
          title: seat === you ? 'You may slide a steading' : `${name(seat)} may slide a steading`,
          detail: 'Choose one of the glowing steadings, or leave them where they are.',
        };
      return { title: `${name(view.turn ?? 0)} may slide a steading`, detail: `${HOUSES.tiska.name}'s power.` };
    case 'freeLevee':
      if (yours)
        return {
          title: seat === you ? 'You have a free levee' : `${name(seat)} has a free levee`,
          detail: 'Place it in a glowing district, or leave it this flood.',
        };
      return { title: `${name(view.turn ?? 0)} has a free levee to place`, detail: `${HOUSES.varrun.name}'s power.` };
    case 'parley':
      return view.config.pledges
        ? { title: 'Parley', detail: 'Give or trade grain. Pledge a seal on where you will push. Then say you are done.' }
        : { title: 'Parley', detail: 'Give or trade grain, and say what you like. Then say you are done.' };
    case 'commit': {
      if (yours) {
        return {
          title: seat === you ? 'Commit your cards' : `${name(seat)}, commit your cards`,
          detail: 'Put up to one card on each tier, pointing west or east. Nobody else can see them.',
        };
      }
      const left = view.ready.filter((ready) => !ready).length;
      return { title: 'Your cards are locked', detail: `Waiting for ${count(left, 'other player')}.` };
    }
    case 'river':
    case 'turnCard': {
      if (view.phase === 'turnCard' && view.turn !== null) {
        if (yours)
          return {
            title: seat === you ? 'You may turn a card round' : `${name(seat)} may turn a card round`,
            detail: 'Choose one of the cards still face down, or leave them all.',
          };
        return { title: `${name(view.turn)} may turn a card round`, detail: `${HOUSES.yalde.name}'s power.` };
      }
      const turned = moment?.events.find((e) => e.type === 'cardTurned');
      if (turned) return { title: describeEvent(turned, telling) ?? '', detail: 'The river runs on.' };
      const reveal = moment?.events.find((e): e is Extract<GameEvent, { type: 'tierResolved' }> => e.type === 'tierResolved')?.reveal;
      const last = view.reveals[view.reveals.length - 1];
      const shownReveal = reveal ?? (view.course.length > 0 ? last : undefined);
      if (!shownReveal) return { title: 'The river runs', detail: 'Everyone has committed. The cards turn, one tier at a time.' };
      if (reveal && !moment?.settled) return { title: `The river reaches ${tierName(reveal.tier)}`, detail: 'West or east?' };
      return {
        title: `The river turns ${SIDE_NAMES[shownReveal.side]}`,
        detail: 'Every card that pointed that way is spent. The others go back to hand.',
      };
    }
    case 'beside':
      return { title: 'The river has run', detail: 'Now the Harvest: first the land beside it.' };
    case 'under':
      return { title: 'Beside the river', detail: 'Each piece there takes grain. Next, the land under it.' };
    case 'silt':
      return { title: 'Under the river', detail: 'Stilthouses score. Steadings without a levee are lost.' };
    case 'discard':
      if (yours) {
        const over = (view.own?.hand.length ?? 0) - view.rules.handLimit;
        return { title: `Discard ${count(over, 'card')}`, detail: `You may keep ${view.rules.handLimit} Current cards.` };
      }
      return { title: 'Too many cards', detail: `Players with more than ${view.rules.handLimit} Current cards discard down.` };
    case 'scoring':
      return { title: 'The last flood is over', detail: 'Count the final scores.' };
    case 'finished': {
      const over = view.result;
      const text = over ? describeEvent({ type: 'gameOver', result: over }, telling) : null;
      return { title: (text ?? 'The game is over').replace(/\.$/, ''), detail: '' };
    }
  }
}

/** The most telling line of a moment, for the headline. */
function lastLine(events: GameEvent[], telling: Telling): string | null {
  for (const event of events) {
    if (event.type === 'parleyBegan' || event.type === 'reshuffled') continue;
    const text = describeEvent(event, telling);
    if (text) return text.replace(/\.$/, '');
  }
  return null;
}
