import { HOUSE_IDS, HOUSES, PRODUCT_NAME, RULES, SCORE_SOURCE_NAMES, SCORE_SOURCES, count, type HouseId } from '@game/data';
import { HouseMark } from '@game/ui';
import type { ReactNode } from 'react';
import { HOUSE_TOLERANCE, SCORE_TOLERANCE } from './blueprint.ts';
import { RiverMap, Sources, Spread, WinRates, type Pair } from './charts.tsx';
import { compareWithBlueprint, describeTally, fairShare, judgeChange, percent, rate, whole } from './findings.ts';
import { mean } from './stats.ts';
import type { Tally } from './tally.ts';

export interface Section {
  players: number;
  worksRounds: number;
  now: Tally;
  before: Tally | null;
  /** The same games with Varrun's free levee taken away. */
  noFreeLevee: Tally | null;
}

export interface SkillProbe {
  name: string;
  players: number;
  games: number;
  meanScore: number;
}

export interface Report {
  kind: 'simulated';
  version: string;
  made: string;
  command: string;
  games: number;
  seed: string;
  bots: string;
  difficulty: string;
  mode: string;
  guildRefill: string;
  twoActions: boolean;
  changes: string[];
  sections: Section[];
  /** The same rules with weaker and stronger players, run only for the blueprint comparison. */
  skill: SkillProbe[];
}

const NAMES = {
  yes: 'The change helps.',
  partly: 'The change helps, but not enough.',
  no: 'The change does not help.',
  unclear: 'No clear effect.',
};

function Blueprint({ tally }: { tally: Tally }) {
  const comparison = compareWithBlueprint(tally);
  if (!comparison) return null;
  const { lines, score } = comparison;
  const inside = lines.filter((line) => line.within).length;
  return (
    <figure className="wide">
      <h3>Beside the blueprint’s table</h3>
      <p className="note">
        {inside} of {lines.length} Houses are within {HOUSE_TOLERANCE} of the blueprint, measured as a multiple of an even share. The mean
        score is {score.ours.toFixed(1)} where the blueprint had {score.blueprint}, a difference of {percent(score.difference, 0)}. The aim
        was within {percent(SCORE_TOLERANCE, 0)}.
      </p>
      <div className="scroll">
        <table>
          <thead>
            <tr>
              <th scope="col">House</th>
              <th scope="col">Blueprint wins</th>
              <th scope="col">These bots win</th>
              <th scope="col">Blueprint, times even share</th>
              <th scope="col">These bots, times even share</th>
              <th scope="col">Within {HOUSE_TOLERANCE}?</th>
            </tr>
          </thead>
          <tbody>
            {lines.map((line) => (
              <tr key={line.house} className={line.within ? '' : 'outside'}>
                <th scope="row">{HOUSES[line.house].name}</th>
                <td>{percent(line.blueprint)}</td>
                <td>{percent(line.ours)}</td>
                <td>{line.blueprintRatio.toFixed(2)}</td>
                <td>{line.ourRatio.toFixed(2)}</td>
                <td>{line.within ? 'Yes' : 'No'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </figure>
  );
}

function PointsByHouse({ tally }: { tally: Tally }) {
  const used = SCORE_SOURCES.filter((source) => tally.sources[source] > 0);
  const average = (house: HouseId, source: (typeof SCORE_SOURCES)[number]) =>
    tally.houseSources[house][source] / Math.max(1, tally.houses[house].appearances);
  return (
    <details>
      <summary>Show points for each House</summary>
      <div className="scroll">
        <table>
          <thead>
            <tr>
              <th scope="col">House</th>
              <th scope="col">All points</th>
              {used.map((source) => (
                <th scope="col" key={source}>
                  {SCORE_SOURCE_NAMES[source]}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {HOUSE_IDS.map((house) => (
              <tr key={house}>
                <th scope="row">{HOUSES[house].name}</th>
                <td>{(tally.houses[house].points / Math.max(1, tally.houses[house].appearances)).toFixed(1)}</td>
                {used.map((source) => (
                  <td key={source}>{average(house, source).toFixed(1)}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}

function Tile({ value, children }: { value: string; children: ReactNode }) {
  return (
    <div>
      <dd>{value}</dd>
      <dt>{children}</dt>
    </div>
  );
}

function Ties({ tally }: { tally: Tally }) {
  const { river, endings, pledges, leader } = tally;
  const tied = river.tiedOldBed + river.tiedWind;
  const level = endings.grain + endings.pieces + endings.shared;
  const sworn = pledges.kept + pledges.broken;
  return (
    <figure className="wide">
      <h3>Ties, leads and pledges</h3>
      <dl className="tiles">
        <Tile value={percent(tied / Math.max(1, river.tiers))}>
          of tiers are tied. The old bed settles {percent(river.tiedOldBed / Math.max(1, tied), 0)} of them and the wind the rest.
        </Tile>
        <Tile value={percent(level / Math.max(1, tally.games))}>
          of games end level on points: {whole(endings.grain)} settled by grain, {whole(endings.pieces)} by pieces, {whole(endings.shared)}{' '}
          shared.
        </Tile>
        <Tile value={percent(leader.won / Math.max(1, leader.clear), 0)}>of players who lead alone after flood 3 go on to win.</Tile>
        {sworn > 0 && (
          <Tile value={percent(pledges.kept / sworn, 0)}>
            of {whole(sworn)} pledges were kept. The bots mean to keep their word, so people may differ.
          </Tile>
        )}
      </dl>
    </figure>
  );
}

function SectionView({ section, report }: { section: Section; report: Report }) {
  const { now, before, players, worksRounds } = section;
  const pair: Pair = { now, before, nowName: before ? 'Changed' : 'Now', beforeName: `Version ${RULES.version}` };
  const verdict = before ? judgeChange(before, now) : null;
  return (
    <section>
      <h2>With {players} players</h2>
      <p className="note">
        {count(worksRounds, 'action')} each per flood{worksRounds === 1 ? ' (Short Works)' : ''}. An even share of wins is{' '}
        {percent(fairShare(now))}.
      </p>
      {verdict && (
        <div className="verdict">
          <p>
            <b>{NAMES[verdict.helps]}</b>
          </p>
          {verdict.lines.map((line) => (
            <p key={line}>{line}</p>
          ))}
        </div>
      )}
      <ul className="points">
        {describeTally(now).map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
      <div className="figures">
        {report.twoActions && <Blueprint tally={now} />}
        <div className="wide">
          <WinRates
            pair={pair}
            which="houses"
            title="How often each House wins"
            note="The dot is the win rate. The bar behind it is the 95% interval: with more games it gets shorter."
          />
        </div>
        <WinRates
          pair={pair}
          which="seats"
          title="How often each seat wins"
          note="In turn order, starting from the randomly chosen first player."
        />
        <WinRates pair={pair} which="styles" title="How often each kind of bot wins" />
        <Spread
          pair={pair}
          pick={(t) => t.scores}
          size={5}
          title="Final scores"
          unit="Points"
          note={
            report.bots === 'mix'
              ? 'Every player in every game. The low group on the left is the bots that act at random.'
              : 'Every player in every game.'
          }
        />
        <Spread
          pair={pair}
          pick={(t) => t.margins}
          size={1}
          title="Winning margin"
          unit="Margin"
          note="Points between first and second place."
        />
        <div className="wide">
          <Sources pair={pair} />
          <PointsByHouse tally={now} />
        </div>
        <div className="wide">
          <RiverMap pair={pair} />
        </div>
        <Ties tally={now} />
      </div>
    </section>
  );
}

function Why({ report }: { report: Report }) {
  const compared = report.sections.flatMap((section) => {
    const comparison = compareWithBlueprint(section.now);
    return comparison ? [{ section, comparison }] : [];
  });
  if (report.skill.length === 0 || compared.length === 0) return null;
  const middle = compared.find(({ section }) => section.players === report.skill[0]!.players)?.comparison.score.blueprint;
  const highest = Math.max(...report.skill.map((probe) => probe.meanScore));
  return (
    <section>
      <h2>Why these numbers differ from the blueprint</h2>
      <div className="story">
        <p>
          The blueprint’s simulator was a separate program with its own computer players. Its source file was not in the project folder, so
          these bots are not a copy of them. They follow the same description and play by the same rules, but they build and steer better.
          The comparison is therefore between two groups of players, not between two readings of the rules.
        </p>
        <p>
          <b>Scores depend on who is playing.</b> With {report.skill[0]!.players} players, the same rules give very different averages as
          the players improve. The blueprint’s {middle} lies inside this range.
        </p>
      </div>
      <figure>
        <div className="bars" style={{ maxWidth: 720 }}>
          {report.skill.map((probe) => (
            <div
              className="bar-row"
              key={probe.name}
              data-tip={`${probe.meanScore.toFixed(1)}|${probe.name}, mean score over ${whole(probe.games)} games`}
            >
              <span className="who">{probe.name}</span>
              <span className="track">
                <i
                  className="now"
                  style={{
                    width: `${(100 * probe.meanScore) / highest}%`,
                    top: '50%',
                    height: 14,
                    marginTop: -7,
                    background: 'var(--river)',
                    borderRadius: '0 4px 4px 0',
                  }}
                />
                {middle && <i className="fair" style={{ left: `${(100 * middle) / highest}%` }} />}
              </span>
              <span className="value">{probe.meanScore.toFixed(1)}</span>
            </div>
          ))}
        </div>
        <p className="note">Mean score. The dashed line is the blueprint’s {middle}.</p>
      </figure>
      <div className="story">
        <p>
          <b>Varrun’s lead comes from one power.</b> These bots use Varrun’s free levee every flood to hold the river where they want it.
          Taking away only that levee gives the last column below. That suggests the blueprint’s players made little use of it.
        </p>
      </div>
      <div className="scroll">
        <table>
          <thead>
            <tr>
              <th scope="col">Players</th>
              <th scope="col">Even share</th>
              <th scope="col">Varrun in the blueprint</th>
              <th scope="col">Varrun here</th>
              <th scope="col">Varrun here without its free levee</th>
            </tr>
          </thead>
          <tbody>
            {compared.map(({ section, comparison }) => (
              <tr key={section.players}>
                <th scope="row">{section.players}</th>
                <td>{percent(fairShare(section.now))}</td>
                <td>{percent(comparison.lines.find((line) => line.house === 'varrun')!.blueprint)}</td>
                <td>{percent(rate(section.now.houses.varrun).rate)}</td>
                <td>{section.noFreeLevee ? percent(rate(section.noFreeLevee.houses.varrun).rate) : ''}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="story">
        <p>
          Neither the rules nor the bots were adjusted to match the table. What this means for the design is a question for real players: if
          people also learn to steer with the free levee, Varrun will need a change.
        </p>
      </div>
    </section>
  );
}

export function ReportPage({ report }: { report: Report }) {
  const sizes = report.sections.map((section) => section.players).join(', ');
  return (
    <>
      <header>
        <div className="page">
          <h1>{PRODUCT_NAME} balance report</h1>
          <p className="kind">
            Simulated games between computer players. No human played any of them. They show how the rules behave with these bots, not how
            people will play.
          </p>
          <p>
            Rules version {report.version}. {whole(report.games)} games with each table size: {sizes}.
          </p>
          {report.changes.length > 0 && (
            <ul className="changed">
              {report.changes.map((change) => (
                <li key={change}>Changed: {change}</li>
              ))}
            </ul>
          )}
        </div>
      </header>
      <main className="page">
        {report.sections.map((section) => (
          <SectionView key={section.players} section={section} report={report} />
        ))}
        <Why report={report} />
        <footer>
          <h3>How these games were played</h3>
          <p>
            Bots: {report.bots === 'mix' ? 'a random mix of all six characters' : `all ${report.bots}`}, {report.difficulty} difficulty.{' '}
            {report.mode}. Guild row refilled from{' '}
            {report.guildRefill === 'random'
              ? 'any card at random, as the blueprint’s simulator did'
              : 'the shuffled deck, as on the table'}
            . Houses are dealt at random. Shuffles start from the word “{report.seed}”, so the same command always gives the same report.
          </p>
          <p>
            <code>{report.command}</code>
          </p>
          <p className="note">Made on {report.made.slice(0, 10)}.</p>
          <p className="note marks">
            {HOUSE_IDS.map((house) => (
              <span key={house}>
                <HouseMark house={house} size={16} weight={1.4} /> {HOUSES[house].name}
              </span>
            ))}
          </p>
        </footer>
      </main>
    </>
  );
}

/** The number a reader most wants from each table size, for the terminal. */
export function summary(report: Report): string {
  return report.sections
    .map((section) => {
      const lines = section.before ? judgeChange(section.before, section.now) : null;
      const houses = HOUSE_IDS.map((house) => {
        const now = percent(rate(section.now.houses[house]).rate);
        const was = section.before ? `${percent(rate(section.before.houses[house]).rate)} -> ` : '';
        return `    ${HOUSES[house].name.padEnd(8)} ${was}${now}`;
      });
      return [
        `With ${section.players} players (even share ${percent(fairShare(section.now))}, mean score ${mean(section.now.scores).toFixed(1)})`,
        ...houses,
        ...(lines
          ? [`  ${NAMES[lines.helps]}`, ...lines.lines.map((line) => `  ${line}`)]
          : describeTally(section.now).map((line) => `  ${line}`)),
      ].join('\n');
    })
    .join('\n\n');
}
