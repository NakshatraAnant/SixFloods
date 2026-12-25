import { count, districtAt, districtName, listOf, prophecy, SCORE_SOURCE_NAMES, SCORE_SOURCES } from '@game/data';
import { describeEvent, type GameEvent, type Seat } from '@game/engine';
import { Button } from '../parts/Button.tsx';
import { Term } from '../rules/Term.tsx';
import { ProphecyCard } from './cards.tsx';
import { useCompact, useNaming, usePlay } from './context.tsx';
import { Foot } from './Foot.tsx';
import { ShowControls, TiersSoFar } from './RiverPanel.tsx';
import { SeatChip } from './SeatChip.tsx';

interface Row {
  seat: Seat;
  grain: number;
  points: number;
  lines: string[];
}

function rowsOf(events: GameEvent[], players: number, say: (event: GameEvent) => string | null): Row[] {
  const rows: Row[] = Array.from({ length: players }, (_, seat) => ({ seat, grain: 0, points: 0, lines: [] }));
  for (const event of events) {
    if (!('seat' in event)) continue;
    const row = rows[event.seat]!;
    if (event.type === 'grain') row.grain += event.amount;
    else if (event.type === 'stilthouseScored' || event.type === 'steadingLost' || event.type === 'leveeTook') row.points += event.points;
    else continue;
    const text = say(event);
    if (text) row.lines.push(text);
  }
  return rows;
}

function broughtYou({ grain, points }: Row): string {
  const gains = [grain > 0 ? `${grain} grain` : '', points > 0 ? count(points, 'point') : ''].filter(Boolean);
  return gains.length > 0 ? `This Harvest brought you ${listOf(gains)}.` : 'This Harvest brought you nothing.';
}

/** What the river brought to each player this flood. */
export function HarvestPanel() {
  const { session, shown, telling, you } = usePlay();
  const compact = useCompact();
  const { view, harvest, resting } = shown;
  const { who } = useNaming();
  const rows = rowsOf(harvest, view.players.length, (event) => describeEvent(event, telling));
  return (
    <>
      <table className="harvest">
        <caption>This Harvest</caption>
        <thead>
          <tr>
            <th scope="col">Player</th>
            <th scope="col">Grain</th>
            <th scope="col">Points</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.seat}>
              <th scope="row">
                <SeatChip house={view.players[row.seat]!.house} size={20} /> {who(row.seat)}
              </th>
              <td className={row.grain > 0 ? 'gained' : 'none'}>{row.grain > 0 ? `+${row.grain}` : '0'}</td>
              <td className={row.points > 0 ? 'gained' : 'none'}>{row.points > 0 ? `+${row.points}` : '0'}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {resting && (
        <details className="harvest-lines">
          <summary>Where it came from</summary>
          <ul>{rows.flatMap((row) => row.lines.map((line, i) => <li key={`${row.seat}-${i + 1}`}>{line}</li>))}</ul>
        </details>
      )}
      <Foot>
        <ShowControls />
        {resting && (
          <div className="next-step">
            {compact && you !== null && <p>{broughtYou(rows[you]!)}</p>}
            <div className="button-row end">
              <Button tone="main" onClick={session.goOn}>
                {view.phase === 'scoring' ? 'Count the final scores' : `Begin flood ${view.flood + 1}`}
              </Button>
            </div>
          </div>
        )}
      </Foot>
      <TiersSoFar />
    </>
  );
}

/** Scores by source, every prophecy face up, and the river's whole history. */
export function FinalPanel({ onAgain, onLeave }: { onAgain: () => void; onLeave: () => void }) {
  const { shown, telling, extras } = usePlay();
  const { view } = shown;
  const { who } = useNaming();
  const result = view.result;
  if (!result) return null;
  const mouth = view.oldBed?.[view.oldBed.length - 1] ?? -1;
  const order = result.ranking;
  const used = SCORE_SOURCES.filter((source) => view.players.some((player) => player.sources[source] > 0));
  return (
    <div className="final">
      <ol className="ranking">
        {order.map(({ seat, place }) => (
          <li key={seat} className={place === 1 ? 'winner' : ''}>
            <span className="place">{place}</span>
            <SeatChip house={view.players[seat]!.house} size={30} />
            <span className="who">{who(seat)}</span>
            <span className="points">{count(view.players[seat]!.points, 'point')}</span>
          </li>
        ))}
      </ol>
      {extras.ending ?? (
        <div className="button-row">
          <Button tone="main" onClick={onAgain}>
            Play again
          </Button>
          <Button onClick={onLeave}>Leave the table</Button>
        </div>
      )}
      {extras.afterwards}
      <h3>Where the points came from</h3>
      <table className="score-table">
        <thead>
          <tr>
            <th scope="col">
              <span className="unseen">Source</span>
            </th>
            {order.map(({ seat }) => (
              <th key={seat} scope="col">
                <SeatChip house={view.players[seat]!.house} size={22} />
                <span className="unseen">{telling.names[seat]}</span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {used.map((source) => (
            <tr key={source}>
              <th scope="row">{SCORE_SOURCE_NAMES[source]}</th>
              {order.map(({ seat }) => (
                <td key={seat}>{view.players[seat]!.sources[source]}</td>
              ))}
            </tr>
          ))}
          <tr className="total">
            <th scope="row">Total</th>
            {order.map(({ seat }) => (
              <td key={seat}>{view.players[seat]!.points}</td>
            ))}
          </tr>
        </tbody>
      </table>
      {view.config.prophecies && (
        <>
          <h3>
            <Term rule="prophecies">Prophecies</Term>
          </h3>
          <ul className="final-prophecies">
            {order.map(({ seat }) => (
              <li key={seat}>
                <p>
                  <SeatChip house={view.players[seat]!.house} size={20} /> {who(seat)}
                </p>
                <div className="prophecies">
                  {(result.prophecies[seat] ?? []).map((id, i) => {
                    const hit = prophecy(id).mouths.includes(mouth);
                    return <ProphecyCard key={`${id}-${i + 1}`} id={id} rules={view.rules} state={hit ? 'fulfilled' : 'missed'} />;
                  })}
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
      <h3>The river's course, flood by flood</h3>
      <ol className="courses">
        {view.courses.map((course, i) => (
          <li key={`flood-${i + 1}`}>
            <strong>Flood {i + 1}</strong> {course.map((position, t) => districtName(districtAt(t + 1, position))).join(', ')}
          </li>
        ))}
      </ol>
      <p className="note">The board shows all {view.courses.length} courses, with the last one on top.</p>
    </div>
  );
}
