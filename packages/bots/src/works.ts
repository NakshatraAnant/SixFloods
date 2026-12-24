import { commissionCost, legalInView, nextFraction, nextInt, settleCost, type Action, type PlayerView, type RngState } from '@game/engine';
import { error } from './commit.ts';
import { crowdPush } from './lattice.ts';
import { cardWorth, guildWorth, leveeWorth, lookAhead, settleWorth, steadingWorth, stilthouseWorth, type Outlook } from './outlook.ts';
import { readTable } from './stakes.ts';
import type { Skill, Temperament } from './styles.ts';

function outlookFor(view: PlayerView, skill: Skill): Outlook {
  if (!skill.readsRiver) return lookAhead(view, null, skill.horizon);
  const table = readTable(view);
  // Rivals' plans are less certain before they have finished building.
  const crowd = crowdPush(view, table.wants, view.viewer ?? 0, table.standing, table.swing).map((push) => push * 0.6);
  return lookAhead(view, crowd, skill.horizon);
}

/** Points an action should bring, less the grain it costs. */
function actionValue(view: PlayerView, outlook: Outlook, action: Action, t: Temperament): number {
  const r = view.rules;
  const grain = outlook.grainWorth;
  switch (action.type) {
    case 'place':
      return settleWorth(view, outlook, action.district, t);
    case 'settle':
      return settleWorth(view, outlook, action.district, t) - settleCost(view, action.seat, action.district) * grain;
    case 'raise': {
      const levee = view.board[action.district]?.levee !== null;
      const gain = stilthouseWorth(view, outlook, action.district, t) - steadingWorth(view, outlook, action.district, t, levee);
      return gain - r.raiseCost * grain;
    }
    case 'embank':
      return leveeWorth(view, outlook, action.district, t) - r.embankCost * grain;
    case 'commission':
      return t.guild * guildWorth(view, outlook, action.card, t) - commissionCost(view, action.card) * grain;
    case 'tithe':
      return r.tithePoints - r.titheCost * grain;
    case 'gather':
      return action.take === 'grain' ? r.gatherGrain * grain * t.grain : r.gatherCards * cardWorth(view);
    case 'slide': {
      const levee = (d: number) => view.board[d]?.levee !== null;
      return (
        steadingWorth(view, outlook, action.to, t, levee(action.to)) - steadingWorth(view, outlook, action.from, t, levee(action.from))
      );
    }
    case 'freeLevee':
      return leveeWorth(view, outlook, action.district, t);
    case 'skip':
      return 0.1;
    default:
      return 0;
  }
}

/** Picks the most promising action, misjudging a little or a lot depending on the difficulty. */
export function chooseAction(view: PlayerView, t: Temperament, skill: Skill, rng: RngState): Action | null {
  const actions = legalInView(view);
  if (actions.length <= 1) return actions[0] ?? null;
  if (nextFraction(rng) < skill.blunder) return actions[nextInt(rng, actions.length)] ?? null;
  const outlook = outlookFor(view, skill);
  let best: Action | null = null;
  let most = Number.NEGATIVE_INFINITY;
  for (const action of actions) {
    const value = actionValue(view, outlook, action, t) + error(rng, skill.worksError);
    if (value > most) {
      most = value;
      best = action;
    }
  }
  return best;
}
