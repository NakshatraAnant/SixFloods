import { HOUSE_LIST, type HouseId, PLAYTEST_WORDS, PRESETS, RULES } from '@game/data';
import { HouseMark } from '@game/ui';
import { PLAYTEST_LIMITS, type PlayerRecord } from '@game/records';
import { Button } from '../parts/Button.tsx';
import { Choices, Tick } from '../parts/fields.tsx';
import { YesNo } from './fields.tsx';
import { newSeat } from './drafts.ts';
import type { PartProps } from './LogForm.tsx';

const SIZES = Array.from({ length: RULES.maxPlayers - RULES.minPlayers + 1 }, (_, i) => RULES.minPlayers + i);
const VERSIONS = Object.values(PRESETS).map((preset) => preset.rules.version);

/** Where, who and which game. */
export function BeforePart({ draft, change, go }: PartProps) {
  const { playtest } = draft;
  const { players, mode, firstPlayer } = playtest;
  const setPlayer = (seat: number, patch: Partial<PlayerRecord>) =>
    change({ players: players.map((player, i) => (i === seat ? { ...player, ...patch } : player)) });
  const setSize = (size: number) =>
    change({
      players: Array.from({ length: size }, (_, seat) => players[seat] ?? newSeat()),
      shortWorks: size >= RULES.largeTableFrom,
      firstPlayer: firstPlayer !== null && firstPlayer < size ? firstPlayer : null,
      winners: playtest.winners.filter((seat) => seat < size),
    });
  const line = (key: 'city' | 'venue' | 'host' | 'version', list?: string) => (
    <label>
      <span className="field-name">{PLAYTEST_WORDS[key]}</span>
      <input
        type="text"
        value={playtest[key]}
        maxLength={PLAYTEST_LIMITS.line}
        list={list}
        onChange={(event) => change({ [key]: event.target.value })}
      />
    </label>
  );

  return (
    <>
      <section className="form-grid" aria-label="Where and when">
        <label>
          <span className="field-name">{PLAYTEST_WORDS.date}</span>
          <input
            type="date"
            value={playtest.date}
            required
            onChange={(event) => event.target.value && change({ date: event.target.value })}
          />
        </label>
        {line('city')}
        {line('venue')}
        {line('host')}
        {line('version', 'versions')}
        <datalist id="versions">
          {VERSIONS.map((version) => (
            <option key={version} value={version} />
          ))}
        </datalist>
      </section>
      <YesNo label={PLAYTEST_WORDS.outside} value={playtest.outside} onChange={(outside) => change({ outside })} />

      <section className="form-block" aria-labelledby="which-game">
        <h2 id="which-game">The game</h2>
        <Choices
          label={PLAYTEST_WORDS.mode}
          value={mode}
          options={[
            { value: 'first-flood', name: 'First Flood', note: `The learning game: ${RULES.firstFloodFloods} floods.` },
            { value: 'full', name: 'Full game', note: `${RULES.floods} floods, with everything.` },
          ]}
          onChange={(chosen) => change({ mode: chosen, housePowers: chosen === 'full' })}
        />
        <Choices
          label="Players"
          value={players.length}
          options={SIZES.map((size) => ({ value: size, name: String(size) }))}
          onChange={setSize}
        />
        <Tick
          label={PLAYTEST_WORDS.shortWorks}
          note="One round of actions in each flood, not two."
          checked={playtest.shortWorks}
          onChange={(shortWorks) => change({ shortWorks })}
        />
        {mode === 'first-flood' && (
          <Tick label="House powers were used" checked={playtest.housePowers} onChange={(housePowers) => change({ housePowers })} />
        )}
      </section>

      <section className="form-block" aria-labelledby="who">
        <h2 id="who">Around the table, clockwise</h2>
        <ol className="seats">
          {players.map((player, seat) => {
            const taken = (house: HouseId) => players.some((other, i) => i !== seat && other.house === house);
            return (
              <li key={seat}>
                <fieldset>
                  <legend>Seat {seat + 1}</legend>
                  <label>
                    <span>{PLAYTEST_WORDS.player}</span>
                    <input
                      type="text"
                      autoComplete="off"
                      value={player.name}
                      maxLength={PLAYTEST_LIMITS.line}
                      onChange={(event) => setPlayer(seat, { name: event.target.value })}
                    />
                  </label>
                  <label>
                    <span>{PLAYTEST_WORDS.house}</span>
                    <span className="house-choice">
                      {player.house && <HouseMark house={player.house} size={26} />}
                      <select
                        value={player.house ?? ''}
                        onChange={(event) => setPlayer(seat, { house: (event.target.value || null) as HouseId | null })}
                      >
                        <option value="">Not written down</option>
                        {HOUSE_LIST.map((house) => (
                          <option key={house.id} value={house.id} disabled={taken(house.id)}>
                            {house.name}
                          </option>
                        ))}
                      </select>
                    </span>
                  </label>
                  <Tick
                    label={PLAYTEST_WORDS.playedBefore}
                    checked={player.playedBefore === true}
                    onChange={(playedBefore) => setPlayer(seat, { playedBefore })}
                  />
                  <Tick
                    label={PLAYTEST_WORDS.first}
                    checked={firstPlayer === seat}
                    onChange={(first) => change({ firstPlayer: first ? seat : null })}
                  />
                </fieldset>
              </li>
            );
          })}
        </ol>
      </section>
      <div className="button-row">
        <Button tone="main" onClick={() => go('during')}>
          Go to the table
        </Button>
      </div>
    </>
  );
}
