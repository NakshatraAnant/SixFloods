import { PRODUCT_NAME, type Rules, SCORE_SOURCE_NAMES, SCORE_SOURCES, TIMED_PHASES, PLAYTEST_WORDS as W } from '@game/data';
import type { ReactNode } from 'react';
import { CropMarks, Overlay, Ruler, Sheet } from '../sheet.tsx';

const Line = ({ label, value, wide }: { label: string; value?: string; wide?: boolean }) => (
  <p className={wide ? 'line wide' : 'line'}>
    <span>{label}</span>
    <b>{value}</b>
  </p>
);
const Tick = ({ children }: { children: ReactNode }) => (
  <span className="tick">
    <i />
    {children}
  </span>
);

/** One page to record a test by hand. The studio's form asks for the same things in the same words. */
export function sessionSheet(rules: Rules): ReactNode {
  const floods = Array.from({ length: rules.floods }, (_, i) => i + 1);
  return (
    <Sheet paper="a4-wide" className="session">
      <header>
        <h1>Session sheet</h1>
        <p>{PRODUCT_NAME}. One sheet for each game. Type it into the studio afterwards.</p>
      </header>
      <div className="session-lines">
        <Line label={W.date} />
        <Line label={W.city} />
        <Line label={W.venue} />
        <Line label={W.host} />
        <Line label={W.version} value={rules.version} />
      </div>
      <p className="session-ticks">
        <Tick>First Flood</Tick>
        <Tick>Full game</Tick>
        <Tick>{W.shortWorks}</Tick>
        <Tick>House powers used</Tick>
        <Tick>{W.outside}</Tick>
      </p>
      <table className="session-players">
        <thead>
          <tr>
            <th scope="col" rowSpan={2}>
              Seat
            </th>
            <th scope="col" rowSpan={2} className="session-name">
              {W.player}
            </th>
            <th scope="col" rowSpan={2}>
              {W.playedBefore}
            </th>
            <th scope="col" rowSpan={2} className="session-house">
              {W.house}
            </th>
            <th scope="col" rowSpan={2}>
              {W.first}
            </th>
            <th scope="colgroup" colSpan={SCORE_SOURCES.length + 1} className="session-group">
              Points by source
            </th>
            <th scope="colgroup" colSpan={3} className="session-group">
              Ask each player before they leave
            </th>
          </tr>
          <tr>
            {SCORE_SOURCES.map((source) => (
              <th key={source} scope="col">
                {SCORE_SOURCE_NAMES[source]}
              </th>
            ))}
            <th scope="col">{W.total}</th>
            <th scope="col">{W.enjoyment}</th>
            <th scope="col">{W.again}</th>
            <th scope="col">{W.price}</th>
          </tr>
        </thead>
        <tbody>
          {Array.from({ length: rules.maxPlayers }, (_, seat) => (
            <tr key={seat}>
              <th scope="row">{seat + 1}</th>
              {Array.from({ length: SCORE_SOURCES.length + 8 }, (_, i) => (
                <td key={i} />
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      <div className="session-low">
        <div>
          <table className="session-times">
            <thead>
              <tr>
                <th scope="col">Minutes</th>
                {floods.map((flood) => (
                  <th key={flood} scope="col">
                    Flood {flood}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {TIMED_PHASES.map((phase) => (
                <tr key={phase.id}>
                  <th scope="row">{phase.name}</th>
                  {floods.map((flood) => (
                    <td key={flood} />
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
          <div className="session-lines pair">
            <Line label="Started at" />
            <Line label="Ended at" />
            <Line label={W.wrongFlips} />
            <Line label={W.reveals} />
            <Line label={W.pledgesMade} />
            <Line label={W.pledgesBroken} />
          </div>
        </div>
        <div className="session-box">
          <h2>{W.wrongRules}</h2>
        </div>
        <div className="session-box">
          <h2>{W.remove}</h2>
        </div>
        <div className="session-box">
          <h2>{W.quotes}</h2>
        </div>
      </div>
      <Overlay paper="a4-wide">
        <CropMarks xs={[9, 288]} ys={[9, 201]} />
        <Ruler x={12} y={196} />
      </Overlay>
    </Sheet>
  );
}
