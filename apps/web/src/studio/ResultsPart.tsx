import { count, HOUSE_LIST, HOUSES, type HouseId } from '@game/data';
import { HouseMark } from '@game/ui';
import {
  brokenPledges,
  type Edition,
  editions,
  FEWEST_APPEARANCES,
  flips,
  GATE,
  isEdition,
  KINDS,
  type Kind,
  kindOf,
  median,
  opinions,
  type PlayerRecord,
  type Playtest,
  pace,
  percent,
  type Rate,
  rateOf,
  SEATS,
  type SimulatedReport,
  type Standing,
  standings,
  stumbles,
} from '@game/records';
import { useEffect, useState } from 'react';
import { Choices } from '../parts/fields.tsx';
import { ask, NO_ANSWER } from '../server.ts';
import { Columns, RateChart, RateKey, type RateRow } from './charts.tsx';
import { FirstFew, ScrollTable } from './fields.tsx';
import { duration, modeName, ruleTitle, rupees, shortDate } from './words.ts';

type Shelf = Kind | 'simulated';
const HOUSES_IN_ORDER = HOUSE_LIST.map((house) => house.id);

/** What the games say, one kind at a time. Different kinds are never added together. */
export function ResultsPart({ playtests }: { playtests: Playtest[] }) {
  const [shelf, setShelf] = useState<Shelf>('table');
  const of = (kind: Kind) => playtests.filter((playtest) => kindOf(playtest) === kind);
  return (
    <>
      <div className="part-head">
        <h1>Results</h1>
      </div>
      <Choices
        label="Which games"
        value={shelf}
        options={[
          ...(Object.keys(KINDS) as Kind[]).map((kind) => ({ value: kind as Shelf, name: `${KINDS[kind].name} (${of(kind).length})` })),
          { value: 'simulated', name: 'Simulated' },
        ]}
        onChange={setShelf}
      />
      {shelf === 'simulated' ? <Simulated /> : <Played key={shelf} kind={shelf} games={of(shelf)} />}
    </>
  );
}

function Played({ kind, games }: { kind: Kind; games: Playtest[] }) {
  const all = editions(games);
  const [chosen, setChosen] = useState(0);
  const edition: Edition | undefined = all[chosen] ?? all[0];
  if (!edition) return <p>{KINDS[kind].about} There are none yet, so there is nothing to show.</p>;
  const mine = games.filter(isEdition(edition));
  const people = mine.reduce((sum, game) => sum + game.players.filter((player) => !player.bot).length, 0);
  return (
    <>
      <p>
        {KINDS[kind].about}
        {all.length > 1 && ' Games with other rules or of another length are counted apart.'}
      </p>
      {all.length > 1 && (
        <label className="edition">
          <span className="field-name">Which rules</span>
          <select value={chosen} onChange={(event) => setChosen(Number(event.target.value))}>
            {all.map(({ mode, version, games: n }, i) => (
              <option key={`${mode} ${version}`} value={i}>
                {modeName(mode)}, rules {version} ({count(n, 'game')})
              </option>
            ))}
          </select>
        </label>
      )}
      <p className="in-short">
        {modeName(edition.mode)}, rules {edition.version}: {count(mine.length, 'game')} with {count(people, 'person', 'people')}.
      </p>
      {kind === 'mixed' ? (
        <>
          <Wins games={mine} who="people" pick={(player) => !player.bot} />
          <Wins games={mine} who="computer players" pick={(player) => player.bot} />
        </>
      ) : (
        <Wins games={mine} />
      )}
      <Pace games={mine} kind={kind} />
      <Opinions games={mine} />
      <Mistakes games={mine} kind={kind} />
    </>
  );
}

function rowsBy(rows: Standing<HouseId>[]): RateRow[] {
  return rows.map((standing) => ({
    key: standing.key,
    name: HOUSES[standing.key].name,
    mark: <HouseMark house={standing.key} size={22} />,
    standing,
  }));
}
const seatRows = (rows: Standing<number>[]): RateRow[] =>
  rows.filter((row) => row.n > 0).map((standing) => ({ key: String(standing.key), name: `Seat ${standing.key + 1}`, standing }));

function Wins({ games, who, pick = () => true }: { games: Playtest[]; who?: string; pick?: (player: PlayerRecord) => boolean }) {
  const houses = standings(games, (player) => (pick(player) ? player.house : null), HOUSES_IN_ORDER);
  // Seats are counted from the first player, because that is what might matter.
  const seats = standings(games, (player, seat) => (pick(player) ? seat : null), SEATS);
  const enough = [...houses, ...seats].some((row) => row.enough);
  const about = who ? ` by ${who}` : '';
  return (
    <section className="form-block">
      <h2>{who ? `Wins by ${who}` : 'Wins'}</h2>
      {enough ? (
        <RateKey />
      ) : (
        <p>
          <strong>Too few games to tell.</strong> A win rate means nothing until a House or a seat has been played {FEWEST_APPEARANCES}{' '}
          times.
        </p>
      )}
      <div className="side-by-side">
        <RateChart caption={`Win rate of each House${about}`} rows={rowsBy(houses)} />
        <RateChart caption={`Win rate of each seat${about}`} rows={seatRows(seats)} />
      </div>
    </section>
  );
}

function Pace({ games, kind }: { games: Playtest[]; kind: Kind }) {
  const sizes = pace(games);
  const timed = sizes.some((size) => size.minutes !== null || size.flood !== null || size.action !== null);
  return (
    <section className="form-block">
      <h2>How long it takes</h2>
      {timed ? (
        <>
          <p>
            The middle value of each: half took longer, half were quicker.
            {kind === 'mixed' && ' Computer players pretend to think, so these times say little about people.'}
          </p>
          <ScrollTable label="How long it takes">
            <table>
              <thead>
                <tr>
                  <th scope="col">Players</th>
                  <th scope="col">Games</th>
                  <th scope="col">Whole game</th>
                  <th scope="col">One flood</th>
                  <th scope="col">One action in Works</th>
                </tr>
              </thead>
              <tbody>
                {sizes.map(({ players, games: n, minutes, flood, action }) => (
                  <tr key={players}>
                    <th scope="row">{players}</th>
                    <td>{n}</td>
                    <td>{minutes === null ? 'Not timed' : `${Math.round(minutes)} min`}</td>
                    <td>{flood === null ? 'Not timed' : duration(flood)}</td>
                    <td>{action === null ? 'Not timed' : duration(action)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </ScrollTable>
        </>
      ) : (
        <p>None of these games was timed.</p>
      )}
    </section>
  );
}

const PLURALS: Record<string, string> = { person: 'people' };

/** "14 of 20, 70%. The true figure is most likely between 48% and 85%." */
function RateLine({ rate, of }: { rate: Rate; of: string }) {
  return (
    <>
      {Math.round(rate.rate * rate.n).toLocaleString('en-IN')} of {rate.n.toLocaleString('en-IN')}{' '}
      {rate.n === 1 ? of : (PLURALS[of] ?? `${of}s`)}, {percent(rate.rate)}. The true figure is most likely between {percent(rate.low)} and{' '}
      {percent(rate.high)}.
    </>
  );
}

const PRICE_STEPS = [1000, 2000, 3000, GATE.price.rupees, 5000];

function Opinions({ games }: { games: Playtest[] }) {
  const { enjoyment, enjoyed, again, prices } = opinions(games);
  const quotes = games.flatMap((game) => game.quotes);
  const remove = games.flatMap((game) => game.remove);
  const middle = median(prices);
  return (
    <section className="form-block">
      <h2>What people thought</h2>
      <dl className="answers">
        <dt>Would play again this week</dt>
        <dd>{again.n === 0 ? 'Nobody has answered yet.' : <RateLine rate={again} of="person" />}</dd>
        <dt>Enjoyment</dt>
        <dd>{enjoyed === null ? 'Nobody has answered yet.' : `The middle mark is ${enjoyed} out of 10.`}</dd>
        <dt>What they would pay</dt>
        <dd>{middle === null ? 'Nobody has answered yet.' : `The middle answer is ${rupees(Math.round(middle))}.`}</dd>
      </dl>
      <div className="side-by-side">
        {enjoyed !== null && <Columns caption="How many people gave each mark for enjoyment" counts={enjoyment} unit="person" />}
        {prices.length > 0 && (
          <table>
            <caption>How many would pay at least</caption>
            <tbody>
              {PRICE_STEPS.map((step) => {
                const share = rateOf(prices.filter((price) => price >= step).length, prices.length);
                return (
                  <tr key={step}>
                    <th scope="row">{rupees(step)}</th>
                    <td>
                      {Math.round(share.rate * share.n)} of {share.n}
                    </td>
                    <td className="share-bar">
                      <i style={{ width: percent(share.rate) }} />
                      <span>{percent(share.rate)}</span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
      {remove.length > 0 && <Said title="What they would take out" texts={remove} />}
      {quotes.length > 0 && <Said title="Exact words" texts={quotes} />}
    </section>
  );
}

function Said({ title, texts }: { title: string; texts: string[] }) {
  return (
    <div className="said">
      <h3>{title}</h3>
      <FirstFew items={texts} few={8}>
        {(shown) => (
          <ul>
            {shown.map((text, i) => (
              <li key={`${i + 1} ${text.slice(0, 20)}`}>{text}</li>
            ))}
          </ul>
        )}
      </FirstFew>
    </div>
  );
}

function Mistakes({ games, kind }: { games: Playtest[]; kind: Kind }) {
  const rules = stumbles(games);
  const wrong = flips(games);
  const broken = brokenPledges(games);
  return (
    <section className="form-block">
      <h2>{kind === 'table' ? 'Common errors' : 'Rules people looked up'}</h2>
      {kind === 'table' && (
        <p>
          {wrong.n === 0 ? (
            'Nobody has counted cards turned the wrong way yet.'
          ) : (
            <>
              Cards turned the wrong way: <RateLine rate={wrong} of="card" />
            </>
          )}
        </p>
      )}
      {broken.n > 0 && (
        <p>
          Pledges broken: <RateLine rate={broken} of="pledge" />
        </p>
      )}
      {rules.length === 0 ? (
        <p>
          {kind === 'table'
            ? 'No rule has been written down as looked up or played wrongly.'
            : 'Nobody has opened a rule during these games.'}
        </p>
      ) : (
        <ScrollTable label="Rules">
          <table>
            <thead>
              <tr>
                <th scope="col">Rule</th>
                {kind === 'table' && <th scope="col">Played wrongly</th>}
                <th scope="col">Looked up</th>
                <th scope="col">Games</th>
                {kind === 'table' && <th scope="col">What happened</th>}
              </tr>
            </thead>
            <tbody>
              {rules.map(({ rule, wrong: times, lookedUp, games: n, notes }) => (
                <tr key={rule}>
                  <th scope="row">{ruleTitle(rule)}</th>
                  {kind === 'table' && <td>{times}</td>}
                  <td>{lookedUp}</td>
                  <td>{n}</td>
                  {kind === 'table' && (
                    <td className="happened">
                      {[...new Set(notes)].map((note) => (
                        <p key={note}>{note}</p>
                      ))}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </ScrollTable>
      )}
    </section>
  );
}

function Simulated() {
  const [reports, setReports] = useState<SimulatedReport[] | string | null>(null);
  const [file, setFile] = useState('');
  const [size, setSize] = useState(0);
  useEffect(() => {
    void ask<SimulatedReport[]>('/api/studio/simulated').then((answer) => setReports(answer?.ok ? answer.body : NO_ANSWER));
  }, []);
  if (reports === null) return <p className="opening">Reading the reports</p>;
  if (typeof reports === 'string') return <p className="why">{reports}</p>;
  const report = reports.find((each) => each.file === file) ?? reports[0];
  if (!report)
    return (
      <p>
        There is no report yet. In the terminal, run <code>npm run sim</code>. It plays thousands of games between computer players and
        writes one.
      </p>
    );
  const section = report.sections.find((each) => each.players === size) ?? report.sections[0]!;
  const standing = <K,>(key: K, wins: number, n: number): Standing<K> => ({
    key,
    wins,
    fair: 1 / section.players,
    enough: n >= FEWEST_APPEARANCES,
    ...rateOf(wins, n),
  });
  return (
    <>
      <p>
        <strong>Nobody played these games.</strong> Computer players did, in the simulator. They show whether the rules treat every House
        alike when everyone plays in the same way. They say nothing about fun, time or errors.
      </p>
      <div className="form-grid">
        <label>
          <span className="field-name">Report</span>
          <select value={report.file} onChange={(event) => setFile(event.target.value)}>
            {reports.map((each) => (
              <option key={each.file} value={each.file}>
                {describe(each)}
              </option>
            ))}
          </select>
        </label>
        <Choices
          label="Players"
          value={section.players}
          options={report.sections.map((each) => ({ value: each.players, name: String(each.players) }))}
          onChange={setSize}
        />
      </div>
      <p className="in-short">
        {count(section.games, 'simulated game')} with {section.players} players, made on {shortDate(report.made)}.
      </p>
      <div className="side-by-side">
        <RateChart
          caption="Win rate of each House, simulated"
          rows={rowsBy(
            HOUSES_IN_ORDER.flatMap((house) =>
              section.houses[house] ? [standing(house, section.houses[house].wins, section.houses[house].appearances)] : [],
            ),
          )}
        />
        <RateChart
          caption="Win rate of each seat, simulated"
          rows={seatRows(section.seats.map(({ wins, appearances }, seat) => standing(seat, wins, appearances)))}
        />
      </div>
    </>
  );
}

function describe({ version, mode, twoActions }: SimulatedReport): string {
  return `${mode}, rules ${version}${twoActions ? ', two actions at every table size' : ''}`;
}
