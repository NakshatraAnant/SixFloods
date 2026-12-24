import { count, districtName, GUILD } from '@game/data';
import { settleCost, type Action, type PlayerView } from '@game/engine';
import { Button } from '../parts/Button.tsx';
import { usePlay } from './context.tsx';
import { Foot } from './Foot.tsx';

/** What a half-made choice would do, and what the button that does it says. */
function draftText(view: PlayerView, draft: Action): { text: string; button: string } | null {
  if (!('seat' in draft)) return null;
  const grain = view.players[draft.seat]?.grain ?? 0;
  const r = view.rules;
  const left = (cost: number) => (cost === 0 ? 'It is free.' : `Costs ${cost} grain and leaves ${grain - cost}.`);
  switch (draft.type) {
    case 'place':
      return { text: `An opening steading in ${districtName(draft.district)}. It is free.`, button: 'Place it here' };
    case 'settle':
      return { text: `Settle in ${districtName(draft.district)}. ${left(settleCost(view, draft.seat, draft.district))}`, button: 'Settle' };
    case 'raise':
      return { text: `Raise a stilthouse in ${districtName(draft.district)}. ${left(r.raiseCost)}`, button: 'Raise' };
    case 'embank':
      return { text: `Build a levee in ${districtName(draft.district)}. ${left(r.embankCost)}`, button: 'Embank' };
    case 'commission':
      return { text: `Commission ${GUILD[draft.card].name}. ${left(GUILD[draft.card].cost(r))}`, button: 'Commission' };
    case 'tithe':
      return { text: `Tithe to score ${r.tithePoints}. ${left(r.titheCost)}`, button: 'Tithe' };
    case 'gather':
      return draft.take === 'grain'
        ? { text: `Gather ${r.gatherGrain} grain. You will have ${grain + r.gatherGrain}.`, button: 'Gather grain' }
        : { text: `Gather ${count(r.gatherCards, 'Current card')} from your deck.`, button: 'Gather cards' };
    case 'slide':
      return { text: `Slide the steading from ${districtName(draft.from)} to ${districtName(draft.to)}.`, button: 'Slide' };
    case 'freeLevee':
      return { text: `Place the free levee in ${districtName(draft.district)}.`, button: 'Place levee' };
    default:
      return null;
  }
}

/** Nothing happens in the game until this is confirmed. */
export function ConfirmBar() {
  const { shown, choice } = usePlay();
  const words = choice.draft ? draftText(shown.view, choice.draft) : null;
  if (!words && !choice.refusal) return null;
  return (
    <Foot>
      <div className="confirm-bar">
        <p role="status">{words ? words.text : choice.refusal}</p>
        <div className="button-row">
          <Button tone="quiet" onClick={choice.undo}>
            {words ? 'Undo' : 'Close'}
          </Button>
          {words && (
            <Button tone="main" onClick={choice.confirm}>
              {words.button}
            </Button>
          )}
        </div>
      </div>
    </Foot>
  );
}
