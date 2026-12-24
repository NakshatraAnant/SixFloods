import { count, GUILD, HOUSES, SCORE_SOURCE_NAMES, SCORE_SOURCES } from '@game/data';
import { piecesOnBoard, type Seat, scoreInView } from '@game/engine';
import { CardsIcon, CheckIcon, GrainIcon, SealIcon } from '@game/ui';
import { useState } from 'react';
import { Dialog } from '../parts/Dialog.tsx';
import { Term } from '../rules/Term.tsx';
import { usePlay } from './context.tsx';
import { SeatChip } from './SeatChip.tsx';

/** Everyone at the table, at a glance. Each opens a sheet with the rest. */
export function Players() {
  const { shown, you, extras } = usePlay();
  const { view } = shown;
  const [open, setOpen] = useState<Seat | null>(null);
  // When everyone acts at once nobody has the turn: a tick shows who has finished.
  const together = view.phase === 'parley' || view.phase === 'commit' || view.phase === 'discard';
  // First Voice only matters while turns are taken.
  const inTurn = ['omen', 'works', 'slide', 'freeLevee'].includes(view.phase);
  return (
    <>
      <ul className="players" data-seats={view.players.length} aria-label="Players">
        {view.players.map((player, seat) => {
          const turn = view.turn === seat;
          const done = together && view.ready[seat];
          const cards = view.counts.hands[seat] ?? 0;
          const mark = extras.away?.includes(seat) ? (
            <span className="mark away">Away</span>
          ) : done ? (
            <span className="mark done">
              <CheckIcon size={15} label="Done" />
            </span>
          ) : inTurn && view.firstVoice === seat ? (
            <span className="mark">First</span>
          ) : null;
          return (
            <li key={player.name}>
              <button type="button" className={`player${turn ? ' turn' : ''}`} onClick={() => setOpen(seat)}>
                <SeatChip house={player.house} spoken />
                <span className="who">
                  <span>{seat === you ? 'You' : player.name}</span>
                  {mark}
                </span>
                <span className="points">
                  {player.points}
                  <span className="unseen"> points</span>
                </span>
                <span className="stock">
                  <GrainIcon size={15} label="Grain" />
                  {player.grain}
                </span>
                <span className="stock">
                  <CardsIcon size={15} label="Cards" />
                  {cards}
                </span>
                {turn && <span className="unseen">Has the turn</span>}
              </button>
            </li>
          );
        })}
      </ul>
      {open !== null && <PlayerSheet seat={open} onClose={() => setOpen(null)} />}
    </>
  );
}

function PlayerSheet({ seat, onClose }: { seat: Seat; onClose: () => void }) {
  const { shown, telling, you } = usePlay();
  const { view, bots } = shown;
  const player = view.players[seat]!;
  const house = HOUSES[player.house];
  const score = scoreInView(view)[seat]!;
  const more = SCORE_SOURCES.filter((source) => score.sources[source] > 0);
  const kind = seat === you ? 'You' : bots.includes(seat) ? 'Computer player' : 'Player';
  return (
    <Dialog title={telling.names[seat]!} onClose={onClose}>
      <p className="house-line">
        <SeatChip house={player.house} size={34} />
        <span>
          <strong>{house.name}</strong>, {house.title}
          <br />
          {kind}
        </span>
      </p>
      {view.config.housePowers ? (
        <p className="reading">{house.power(view.rules, view.players.length)}</p>
      ) : (
        <p className="reading">House powers are off in this game.</p>
      )}
      <dl className="facts">
        <dt>On the delta</dt>
        <dd>{count(piecesOnBoard(view, seat), 'piece')}</dd>
        <dt>In supply</dt>
        <dd>
          {count(player.steadings, 'steading')}, {count(player.stilthouses, 'stilthouse')}
        </dd>
        <dt>Current cards</dt>
        <dd>
          {view.counts.hands[seat]} in hand, {view.counts.decks[seat]} in the deck, {player.discard.length} discarded
        </dd>
        {view.config.pledges && (
          <>
            <dt>
              <Term rule="pledges">Seals</Term>
            </dt>
            <dd>
              {player.seals} of their own
              {player.heldSeals.map((from, i) => (
                <SealIcon key={i} house={view.players[from]!.house} label={`A seal kept from ${telling.names[from]}`} />
              ))}
            </dd>
          </>
        )}
        {view.config.guildCards && (
          <>
            <dt>
              <Term rule="guild">Guild cards</Term>
            </dt>
            <dd>{player.guild.length > 0 ? player.guild.map((id) => GUILD[id].name).join(', ') : 'None'}</dd>
          </>
        )}
      </dl>
      <h3>{view.phase === 'finished' ? 'Final score' : 'If the game ended now'}</h3>
      <table className="sources">
        <tbody>
          {more.map((source) => (
            <tr key={source}>
              <th scope="row">{SCORE_SOURCE_NAMES[source]}</th>
              <td>{score.sources[source]}</td>
            </tr>
          ))}
          <tr className="total">
            <th scope="row">Total</th>
            <td>{score.total}</td>
          </tr>
        </tbody>
      </table>
      {view.config.prophecies && seat !== you && view.phase !== 'finished' && (
        <p className="note">Their prophecies are secret, so they are left out.</p>
      )}
    </Dialog>
  );
}
