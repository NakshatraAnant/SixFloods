import { count, ENJOYMENT_MAX, HOUSES, PLAYTEST_WORDS, SCORE_SOURCE_NAMES, SCORE_SOURCES, type ScoreSource } from '@game/data';
import { HouseMark } from '@game/ui';
import { leaders, PLAYTEST_LIMITS, type PlayerRecord, type Playtest, totalOf } from '@game/records';
import { Choices, Tick } from '../parts/fields.tsx';
import { NumberField, Remarks, YesNo } from './fields.tsx';
import type { PartProps } from './LogForm.tsx';
import { seatName } from './words.ts';

/** Sources of points that First Flood does not have. */
const FULL_ONLY: ScoreSource[] = ['prophecies', 'guild', 'seals'];
const MARKS = Array.from({ length: ENJOYMENT_MAX + 1 }, (_, mark) => ({ value: mark, name: String(mark) }));
const NONE = Object.fromEntries(SCORE_SOURCES.map((source) => [source, 0])) as Record<ScoreSource, number>;

/** Scores, and what everyone thought. */
export function AfterPart({ draft, change }: PartProps) {
  const { playtest } = draft;
  const { players } = playtest;
  const setPlayer = (seat: number, patch: Partial<PlayerRecord>) =>
    change({ players: players.map((player, i) => (i === seat ? { ...player, ...patch } : player)) });
  return (
    <>
      <section className="form-block" aria-labelledby="players-after">
        <h2 id="players-after">Player by player</h2>
        <p>Open one player at a time, and hand them the phone for the three questions.</p>
        {players.map((player, seat) => (
          <PlayerAfter
            key={seat}
            name={seatName(playtest, seat)}
            player={player}
            full={playtest.mode === 'full'}
            onChange={(patch) => setPlayer(seat, patch)}
          />
        ))}
      </section>
      <Winner playtest={playtest} onChange={(winners) => change({ winners })} />
      <section className="form-block" aria-labelledby="whole-game">
        <h2 id="whole-game">The whole game</h2>
        <div className="form-grid">
          <NumberField
            label="Minutes, from the first piece to the final scores"
            decimals
            most={PLAYTEST_LIMITS.minutes}
            value={playtest.minutes}
            onChange={(minutes) => change({ minutes })}
          />
          <NumberField
            label={PLAYTEST_WORDS.reveals}
            most={PLAYTEST_LIMITS.cards}
            value={playtest.cardsTurned}
            onChange={(cardsTurned) => change({ cardsTurned })}
          />
          <NumberField
            label={PLAYTEST_WORDS.wrongFlips}
            most={PLAYTEST_LIMITS.cards}
            value={playtest.cardsTurnedWrongly}
            onChange={(cardsTurnedWrongly) => change({ cardsTurnedWrongly })}
          />
        </div>
        <YesNo
          label="Did the group ask to play again within the week?"
          unknown="Not known yet"
          value={playtest.groupAgain}
          onChange={(groupAgain) => change({ groupAgain })}
        />
        <p className="note">You can save now and come back to this one when the week is over.</p>
      </section>
      <section className="form-block" aria-label="What people said">
        <Remarks
          label={PLAYTEST_WORDS.remove}
          add="Add it"
          items={playtest.remove}
          longest={PLAYTEST_LIMITS.remark}
          onChange={(remove) => change({ remove })}
        />
        <Remarks
          label={PLAYTEST_WORDS.quotes}
          add="Keep these words"
          items={playtest.quotes}
          longest={PLAYTEST_LIMITS.remark}
          onChange={(quotes) => change({ quotes })}
        />
      </section>
    </>
  );
}

function PlayerAfter({
  name,
  player,
  full,
  onChange,
}: {
  name: string;
  player: PlayerRecord;
  full: boolean;
  onChange: (patch: Partial<PlayerRecord>) => void;
}) {
  const total = totalOf(player);
  const sources = SCORE_SOURCES.filter((source) => full || !FULL_ONLY.includes(source));
  const answered = player.enjoyment !== null && player.again !== null && player.price !== null;
  return (
    <details className="player-after">
      <summary>
        {player.house && <HouseMark house={player.house} size={24} />}
        <span>
          {name}
          {player.house && `, ${HOUSES[player.house].name}`}
        </span>
        <span className="so-far">
          {total === null ? 'No points yet' : count(total, 'point')}
          {answered ? ', answered' : ''}
        </span>
      </summary>
      <div className="form-block">
        <div className="points-grid">
          {sources.map((source) => (
            <NumberField
              key={source}
              label={SCORE_SOURCE_NAMES[source]}
              most={PLAYTEST_LIMITS.points}
              value={player.sources ? player.sources[source] : null}
              onChange={(points) => onChange({ sources: { ...(player.sources ?? NONE), [source]: points ?? 0 } })}
            />
          ))}
        </div>
        {player.sources ? (
          <p className="total-line">
            Total <strong>{total}</strong>
          </p>
        ) : (
          <NumberField
            label="Or only the total, if nobody wrote down where the points came from"
            most={PLAYTEST_LIMITS.points * SCORE_SOURCES.length}
            value={player.total}
            onChange={(points) => onChange({ total: points })}
          />
        )}
        <div className="marks">
          <Choices
            label={PLAYTEST_WORDS.enjoyment}
            value={player.enjoyment ?? -1}
            options={MARKS}
            onChange={(enjoyment) => onChange({ enjoyment })}
          />
        </div>
        <YesNo label={PLAYTEST_WORDS.again} unknown="Not asked" value={player.again} onChange={(again) => onChange({ again })} />
        <NumberField
          label={PLAYTEST_WORDS.price}
          before="₹"
          most={PLAYTEST_LIMITS.rupees}
          value={player.price}
          onChange={(price) => onChange({ price })}
        />
      </div>
    </details>
  );
}

/** The points usually say who won. After a tie, or with points missing, it is ticked. */
function Winner({ playtest, onChange }: { playtest: Playtest; onChange: (winners: number[]) => void }) {
  const { players, winners } = playtest;
  const best = leaders(players);
  if (best.length === 1)
    return (
      <p className="winner-line">
        <strong>{seatName(playtest, best[0]!)} won</strong> with {count(totalOf(players[best[0]!]!)!, 'point')}.
      </p>
    );
  const seats = best.length > 1 ? best : players.map((_, seat) => seat);
  return (
    <fieldset className="winner-ticks">
      <legend className="field-name">
        {best.length > 1
          ? 'These players tied. Who won? Most grain wins, then most pieces. Tick more than one if they share it.'
          : 'Who won?'}
      </legend>
      <div className="winner-seats">
        {seats.map((seat) => (
          <Tick
            key={seat}
            label={seatName(playtest, seat)}
            checked={winners.includes(seat)}
            onChange={(won) => onChange(won ? [...winners, seat].sort((a, b) => a - b) : winners.filter((other) => other !== seat))}
          />
        ))}
      </div>
    </fieldset>
  );
}
