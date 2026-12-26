import { count, GUILD, HOUSES } from '@game/data';
import { Term } from '../rules/Term.tsx';
import { HandStacks, ProphecyCard } from './cards.tsx';
import { usePlay } from './context.tsx';
import { SeatChip } from './SeatChip.tsx';

/** What one player holds: hand, prophecies, guild cards and supply. Drawn only from that player's own view. */
export function Holdings() {
  const { shown } = usePlay();
  const { view } = shown;
  if (view.viewer === null || !view.own) return null;
  const player = view.players[view.viewer]!;
  const house = HOUSES[player.house];
  const committing = view.phase === 'commit' && shown.seat !== null;
  return (
    <section className="holdings" aria-label="What you hold">
      <div className="holding-stack">
        <div className="holding house-holding">
          <SeatChip house={player.house} size={34} />
          <div>
            <h3>{house.name}</h3>
            <p>{view.config.housePowers ? house.short(view.rules, view.players.length) : 'Powers are off in this game.'}</p>
            <p>
              {player.grain} grain. In supply: {count(player.steadings, 'steading')}, {count(player.stilthouses, 'stilthouse')}
              {view.config.pledges ? `, ${count(player.seals, 'seal')}` : ''}.
            </p>
          </div>
        </div>
        {player.guild.length > 0 && (
          <div className="holding guild-holding">
            <h3>
              <Term rule="guild">Guild cards</Term>
            </h3>
            <ul className="held-guild">
              {player.guild.map((id, i) => (
                <li key={`${id}-${i + 1}`}>
                  <strong>{GUILD[id].name}</strong> {GUILD[id].text(view.rules)}
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
      <div className="holding-stack">
        {!committing && (
          <div className="holding">
            <h3>
              <Term rule="commit">Current cards</Term>
            </h3>
            <HandStacks cards={view.own.hand} />
          </div>
        )}
        {view.own.prophecies.length > 0 && (
          <div className="holding">
            <h3>
              <Term rule="prophecies">Prophecies</Term>
            </h3>
            <p className="prophecy-note">Each scores if the river ends the final flood there.</p>
            <div className="prophecies">
              {view.own.prophecies.map((id, i) => (
                <ProphecyCard key={`${id}-${i + 1}`} id={id} rules={view.rules} />
              ))}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
