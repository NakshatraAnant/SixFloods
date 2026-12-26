import { ACTION_LIST } from '@game/data';
import { useState } from 'react';
import { Button } from '../parts/Button.tsx';
import { Dialog } from '../parts/Dialog.tsx';
import { rulebookAddress } from '../rules/address.ts';
import { Term } from '../rules/Term.tsx';
import { usePlay } from './context.tsx';
import { SpeedPicker } from './TopBand.tsx';

export function GameMenu({ onClose, onLeave }: { onClose: () => void; onLeave: () => void }) {
  const { shown, extras } = usePlay();
  const { rules, config, phase } = shown.view;
  const [leaving, setLeaving] = useState(false);
  const actions = ACTION_LIST.filter((action) => action.id !== 'commission' || config.guildCards);
  return (
    <Dialog title="Menu" onClose={onClose}>
      {extras.menu}
      <SpeedPicker />
      <h3>Actions in Works</h3>
      <table className="reference">
        <tbody>
          {actions.map((action) => (
            <tr key={action.id}>
              <th scope="row">
                <Term rule={action.id}>{action.name}</Term>
                <span className="cost">{action.cost(rules)}</span>
              </th>
              <td>{action.text(rules)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="note">
        Rules version {rules.version}. {config.mode === 'first-flood' ? 'First Flood, the learning game.' : 'The full game.'} The list of
        players runs clockwise. “First” marks <Term rule="first-voice">First Voice</Term>, the player who acts first.
      </p>
      <p>
        <a href={rulebookAddress(rules)} target="_blank" rel="noreferrer">
          Open the rulebook in a new tab
        </a>
      </p>
      <div className="button-row end">
        {leaving ? (
          <>
            <p className="prompt">Leave this game? {phase === 'finished' ? '' : (extras.leaving ?? 'It cannot be picked up again.')}</p>
            <Button tone="quiet" onClick={() => setLeaving(false)}>
              Stay
            </Button>
            <Button tone="main" onClick={onLeave}>
              Leave
            </Button>
          </>
        ) : (
          <Button onClick={() => setLeaving(true)}>Leave the game</Button>
        )}
      </div>
    </Dialog>
  );
}
