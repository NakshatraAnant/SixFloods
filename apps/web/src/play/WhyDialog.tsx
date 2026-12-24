import { capital, districtName, listOf, SIDE_NAMES, tierName } from '@game/data';
import { describeReason, partStrength, type PushPart, type PushSide, type TierReveal } from '@game/engine';
import { Dialog } from '../parts/Dialog.tsx';
import { Term } from '../rules/Term.tsx';
import { useNaming, usePlay } from './context.tsx';
import { SeatChip } from './SeatChip.tsx';

/** The full reckoning for one tier. */
export function WhyDialog({ reveal, onClose }: { reveal: TierReveal; onClose: () => void }) {
  const { shown, telling, you } = usePlay();
  const { who } = useNaming();
  const players = shown.view.players;
  const names = (seats: number[]) => listOf(seats.map((seat) => (seat === you ? 'you' : telling.names[seat]!)));

  const line = (part: PushPart) => {
    if (part.kind === 'card')
      return (
        <>
          <SeatChip house={players[part.seat]!.house} size={18} /> {who(part.seat)}, a {part.strength}
          {part.sluice > 0 ? ` with the Sluice marker, ${part.sluice} more` : ''}
        </>
      );
    if (part.kind === 'oldBed')
      return (
        <>
          The <Term rule="old-bed">old bed</Term>: the river stood here last flood and went this way
        </>
      );
    return (
      <>
        The <Term rule="levees">levee</Term> in {districtName(part.district)} pushes the river away
      </>
    );
  };

  const column = (name: string, push: PushSide) => (
    <section className="reckoning">
      <h3>
        {name} to {districtName(push.district)}
      </h3>
      <table>
        <tbody>
          {push.parts.map((part) => (
            <tr key={part.kind === 'card' ? `card-${part.seat}` : part.kind === 'levee' ? `levee-${part.district}` : 'oldBed'}>
              <th scope="row">{line(part)}</th>
              <td>{partStrength(part)}</td>
            </tr>
          ))}
          {push.parts.length === 0 && (
            <tr>
              <th scope="row">Nothing pushed this way</th>
              <td>0</td>
            </tr>
          )}
          <tr className="total">
            <th scope="row">Total</th>
            <td>{push.total}</td>
          </tr>
        </tbody>
      </table>
    </section>
  );

  return (
    <Dialog title={`Why the river turned ${SIDE_NAMES[reveal.side]} at ${tierName(reveal.tier)}`} onClose={onClose}>
      <p className="reading">
        {describeReason(reveal)}
        {reveal.west.total === reveal.east.total && (
          <>
            {' '}
            <Term rule="ties">About ties</Term>
          </>
        )}
      </p>
      <div className="reckonings">
        {column('West', reveal.west)}
        {column('East', reveal.east)}
      </div>
      {reveal.spent.length > 0 && (
        <p className="note">
          <Term rule="winners-pay">Winners pay</Term>: {names(reveal.spent)} spent {reveal.spent.length === 1 ? 'that card' : 'those cards'}
          .
        </p>
      )}
      {reveal.kept.length > 0 && (
        <p className="note">
          <Term rule="winners-pay">Losers keep</Term>: {capital(names(reveal.kept))} took{' '}
          {reveal.kept.length === 1 ? 'that card' : 'those cards'} back.
        </p>
      )}
    </Dialog>
  );
}
