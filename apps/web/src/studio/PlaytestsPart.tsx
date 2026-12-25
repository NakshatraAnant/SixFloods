import { count, HOUSES } from '@game/data';
import { KINDS, kindOf, longDate, type Playtest, type StudioData } from '@game/records';
import { takeBack, useOutbox } from '../outbox.ts';
import { Button } from '../parts/Button.tsx';
import { navigate } from '../router.tsx';
import { removeKept } from './data.ts';
import { beginDraft, dropDraft, useDrafts } from './drafts.ts';
import { DeleteButton, FirstFew, ScrollTable } from './fields.tsx';
import { modeName, shortDate, winnerSentence } from './words.ts';

const open = (id: string) => navigate(`/studio/playtests/${id}`);

/** Everything that has been played, and the way to write down the next one. */
export function PlaytestsPart({ data }: { data: StudioData | null }) {
  const { waiting, held } = useOutbox();
  const drafts = Object.values(useDrafts()).sort((a, b) => b.changed - a.changed);
  const saved = data?.playtests ?? [];
  const mine = waiting.filter((each) => each.to === 'studio');
  // A record that is still waiting here is newer than the one on the server.
  const tables = saved.filter((each) => each.place === 'table' && !mine.some(({ playtest }) => playtest.id === each.id));
  const screens = saved.filter((each) => each.place !== 'table');
  const last = [...mine.map((each) => each.playtest), ...tables][0];

  return (
    <>
      <div className="part-head">
        <h1>Playtests</h1>
        <Button tone="main" onClick={() => open(beginDraft(last))}>
          Log a playtest
        </Button>
      </div>

      {drafts.length > 0 && (
        <section aria-labelledby="unfinished">
          <h2 id="unfinished">Still being written</h2>
          <ul className="log-list">
            {drafts.map(({ playtest, clock }) => (
              <li key={playtest.id}>
                <Heading playtest={playtest} />
                <p>{clock ? 'The timer is running.' : 'Only on this device so far.'}</p>
                <div className="button-row">
                  <Button onClick={() => open(playtest.id)}>Carry on</Button>
                  <DeleteButton what="this draft" onDelete={() => dropDraft(playtest.id)} />
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      {mine.length > 0 && (
        <section aria-labelledby="waiting">
          <h2 id="waiting">Saved on this device, not sent yet</h2>
          <p role="status">
            {held === 'locked'
              ? 'They are sent as soon as the studio is opened with its key.'
              : 'They are sent by themselves as soon as the server answers.'}
          </p>
          <ul className="log-list">
            {mine.map(({ playtest, refused }) => (
              <li key={playtest.id}>
                <Heading playtest={playtest} />
                <p>{winnerSentence(playtest)}</p>
                {refused && <p className="why">The server did not take it. {refused}</p>}
                <div className="button-row">
                  <Button onClick={() => open(playtest.id)}>Open</Button>
                  <DeleteButton what="this playtest" onDelete={() => takeBack(playtest.id)} />
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      {data && (
        <section aria-labelledby="tables">
          <h2 id="tables">{KINDS.table.name}</h2>
          {tables.length === 0 ? (
            <p>
              No playtest has been logged yet. Print the kit, gather four or more people, and press “Log a playtest” when they sit down.
            </p>
          ) : (
            <FirstFew items={tables} few={12}>
              {(shown) => (
                <ul className="log-list">
                  {shown.map((playtest) => (
                    <li key={playtest.id}>
                      <Heading playtest={playtest} />
                      <p>
                        {winnerSentence(playtest)} {playtest.outside && outsideSentence(playtest)}
                      </p>
                      <div className="button-row">
                        <Button onClick={() => open(playtest.id)}>Open</Button>
                        <DeleteButton what="this playtest" onDelete={() => removeKept('playtests', playtest.id)} />
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </FirstFew>
          )}
        </section>
      )}

      {data && (
        <section aria-labelledby="screens">
          <h2 id="screens">On screens</h2>
          {screens.length === 0 ? (
            <p>No game has been finished on a screen yet. Finished games come in by themselves, without names.</p>
          ) : (
            <Screens games={screens} />
          )}
        </section>
      )}
    </>
  );
}

function outsideSentence({ groupAgain }: Playtest): string {
  if (groupAgain === null) return 'An outside group. Whether they asked to play again is still open.';
  return groupAgain ? 'An outside group that asked to play again.' : 'An outside group that did not ask to play again.';
}

function Heading({ playtest }: { playtest: Playtest }) {
  const { date, city, venue, mode, players, minutes } = playtest;
  return (
    <h3>
      {longDate(date)}
      <span>
        {[venue, city].filter(Boolean).join(', ') || 'No place written down'}. {modeName(mode)} with {count(players.length, 'player')}
        {minutes ? `, ${Math.round(minutes)} minutes` : ''}.
      </span>
    </h3>
  );
}

function Screens({ games }: { games: Playtest[] }) {
  return (
    <>
      <p>
        {games.length === 1 ? 'One finished game. It' : `${games.length} finished games. They`} came in by{' '}
        {games.length === 1 ? 'itself' : 'themselves'}, without names.
      </p>
      <FirstFew items={games} few={12}>
        {(shown) => (
          <ScrollTable label="Finished games on screens">
            <table>
              <thead>
                <tr>
                  <th scope="col">Date</th>
                  <th scope="col">Kind</th>
                  <th scope="col">Game</th>
                  <th scope="col">Players</th>
                  <th scope="col">Won by</th>
                  <th scope="col">Minutes</th>
                  <th scope="col">
                    <span className="unseen">Delete</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {shown.map((game) => {
                  const bots = game.players.filter((player) => player.bot).length;
                  const won = game.winners.map((seat) => {
                    const { house, bot } = game.players[seat]!;
                    return `${house ? HOUSES[house].name : 'Unknown'}${bot ? ', the computer' : ''}`;
                  });
                  return (
                    <tr key={game.id}>
                      <th scope="row">{shortDate(game.at)}</th>
                      <td>{kindOf(game) === 'people' ? 'People only' : 'With the computer'}</td>
                      <td>{modeName(game.mode)}</td>
                      <td>
                        {game.players.length}
                        {bots > 0 && `, ${bots} of them the computer`}
                      </td>
                      <td>{won.join(' and ')}</td>
                      <td>{game.minutes === null ? '' : Math.round(game.minutes)}</td>
                      <td>
                        <DeleteButton what="this game" onDelete={() => removeKept('playtests', game.id)} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </ScrollTable>
        )}
      </FirstFew>
    </>
  );
}
