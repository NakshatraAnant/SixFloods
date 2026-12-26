import { capital, count, districtName, tierName, tierOf, type DistrictId } from '@game/data';
import { pieceIn, previewDistrict, type Action } from '@game/engine';
import { CloseIcon } from '@game/ui';
import { useRef } from 'react';
import { Button } from '../parts/Button.tsx';
import { Term } from '../rules/Term.tsx';
import { SeatChip } from './SeatChip.tsx';
import { useNaming, usePlay } from './context.tsx';
import { useKeepInPanel } from './sight.ts';

/** Everything worth knowing about a district before choosing it. */
export function DistrictSheet({ district, actions = false }: { district: DistrictId; actions?: boolean }) {
  const { session, shown, choice, you } = usePlay();
  const { view, seat } = shown;
  const { whose } = useNaming();
  const sheet = useRef<HTMLElement>(null);
  useKeepInPanel(sheet, district);
  const looker = seat ?? you ?? 0;
  const p = previewDistrict(view, looker, district);
  const mine = pieceIn(view.board[district]!, looker);
  const free = p.slots - p.occupants.length;
  const yours = looker === you || view.viewer === looker ? 'your' : `${view.players[looker]!.name}'s`;
  const under: string[] = [];
  if (!mine || mine.kind === 'stilthouse') {
    under.push(mine ? `${capital(yours)} stilthouse scores ${p.stilthousePoints}.` : `A stilthouse scores ${p.stilthousePoints}.`);
  }
  if (mine?.kind !== 'stilthouse') {
    const which = mine ? `${capital(yours)} steading` : 'A steading';
    under.push(p.steadingSafe ? `${which} is saved by the levee.` : `${which} is lost, and scores ${p.steadingPoints}.`);
    if (mine) under.push(`A stilthouse here would score ${p.stilthousePoints}.`);
  }
  if (p.levee !== null) under.push('The levee is then gone.');

  const choose = (type: 'settle' | 'raise' | 'embank', label: string) => {
    const action: Action = { type, seat: looker, district };
    return (
      <Button why={session.why(action)} onClick={() => choice.propose(action)}>
        {label}
      </Button>
    );
  };

  return (
    <section className="district-sheet" ref={sheet} aria-label={districtName(district)}>
      <header>
        <h3>
          {districtName(district)} <span className="of-tier">{tierName(tierOf(district))}</span>
        </h3>
        <button type="button" className="icon-button" onClick={choice.undo} aria-label="Close">
          <CloseIcon />
        </button>
      </header>
      <dl className="facts">
        <dt>Who lives here</dt>
        <dd>
          {p.occupants.map(({ seat: owner, kind }) => (
            <span key={owner} className="tenant">
              <SeatChip house={view.players[owner]!.house} size={18} />
              {capital(whose(owner))} {kind}
            </span>
          ))}
          <span>{free === 0 ? 'Full' : `${count(free, 'free slot')}`}</span>
        </dd>
        <dt>
          <Term rule="silt">Silt</Term>
        </dt>
        <dd>
          {p.silt === 0 ? 'None' : p.silt}
          {p.levee !== null && `, and ${whose(p.levee)} levee`}
        </dd>
        <dt>
          <Term rule="beside">River beside it</Term>
        </dt>
        <dd>Each piece takes {p.besideGrain} grain.</dd>
        <dt>
          <Term rule="under">River through it</Term>
        </dt>
        <dd>{under.join(' ')}</dd>
      </dl>
      {actions && seat !== null && (
        <div className="button-row">
          {mine === null && choose('settle', `Settle for ${p.settleCost} grain`)}
          {mine?.kind === 'steading' && choose('raise', `Raise for ${view.rules.raiseCost} grain`)}
          {mine?.kind === 'steading' && choose('embank', `Embank for ${view.rules.embankCost} grain`)}
        </div>
      )}
    </section>
  );
}
