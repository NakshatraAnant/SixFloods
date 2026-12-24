import { DIFFICULTIES, DIFFICULTY_TEXT, type Difficulty } from '@game/bots';
import { HOUSE_LIST, number, PRESETS, RULES, type HouseId, type PresetId } from '@game/data';
import { useState } from 'react';
import type { LocalSetup } from '../game/local.ts';
import { Button } from '../parts/Button.tsx';
import { Choices, Stepper, Tick } from '../parts/fields.tsx';
import { readSaved, save } from '../store.ts';

interface SeatForm {
  name: string;
  bot: boolean;
  house: HouseId | '';
}

interface Form {
  together: boolean;
  full: boolean;
  count: number;
  /** Always eight, so a seat keeps its name when the table shrinks and grows. */
  seats: SeatForm[];
  difficulty: Difficulty;
  powers: boolean;
  /** Null follows the usual rule for the number of players. */
  shortWorks: boolean | null;
  preset: PresetId;
}

const KEY = 'new-game';
export const NAME_LENGTH = 14;
/** Names for computer players. All start differently, so the log is easy to follow. */
const BOT_NAMES = ['Asha', 'Ben', 'Dina', 'Farid', 'Joel', 'Mira', 'Noor', 'Tomas'];

const FRESH: Form = {
  together: false,
  full: false,
  count: 5,
  seats: Array.from({ length: RULES.maxPlayers }, () => ({ name: '', bot: false, house: '' as const })),
  difficulty: 'easy',
  powers: false,
  shortWorks: null,
  preset: '1.0',
};

/** Fills in what was left blank. Seat 1 is always a person. */
function seatsOf(form: Form): { name: string; bot: boolean; house?: HouseId }[] {
  const seats = form.seats.slice(0, form.count);
  const taken = new Set(seats.map((seat) => seat.name.trim().toLowerCase()).filter(Boolean));
  const spare = BOT_NAMES.filter((name) => !taken.has(name.toLowerCase()));
  return seats.map((seat, i) => {
    const bot = i > 0 && (form.together ? seat.bot : true);
    const typed = form.together || i === 0 ? seat.name.trim() : '';
    const name = typed || (bot ? spare.shift()! : `Player ${i + 1}`);
    return seat.house ? { name, bot, house: seat.house } : { name, bot };
  });
}

function problemWith(form: Form): string | null {
  const seats = seatsOf(form);
  const names = seats.map((seat) => seat.name.toLowerCase());
  if (new Set(names).size < names.length) return 'Two players have the same name. Change one of them.';
  const houses = seats.flatMap((seat) => (seat.house ? [seat.house] : []));
  if (new Set(houses).size < houses.length) return 'Two players have the same House. Change one of them.';
  return null;
}

export function NewGame({ onStart }: { onStart: (setup: LocalSetup) => void }) {
  const [form, setForm] = useState<Form>(() => ({ ...FRESH, ...readSaved<Partial<Form>>(KEY) }));
  const change = (patch: Partial<Form>) => setForm((now) => ({ ...now, ...patch }));
  const changeSeat = (at: number, patch: Partial<SeatForm>) =>
    change({ seats: form.seats.map((seat, i) => (i === at ? { ...seat, ...patch } : seat)) });
  const large = form.count >= RULES.largeTableFrom;
  const shortWorks = form.shortWorks ?? large;
  const problem = problemWith(form);
  const shownSeats = form.together ? form.count : 1;
  const seats = seatsOf(form);

  const start = () => {
    save(KEY, form);
    onStart({
      seats,
      mode: form.full ? 'full' : 'first-flood',
      housePowers: form.full || form.powers,
      shortWorks,
      difficulty: form.difficulty,
      preset: large ? form.preset : '1.0',
    });
  };

  return (
    <main className="new-game">
      <h1>New game</h1>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (!problem) start();
        }}
      >
        <Choices
          label="Who is playing?"
          value={form.together ? 'together' : 'alone'}
          options={[
            { value: 'alone', name: 'Just me', note: 'You play against the computer.' },
            {
              value: 'together',
              name: 'Several of us, one screen',
              note: 'You pass the device round. It covers itself before anything secret is shown.',
            },
          ]}
          onChange={(value) => change({ together: value === 'together' })}
        />
        <Choices
          label="Which game?"
          value={form.full ? 'full' : 'first'}
          options={[
            {
              value: 'first',
              name: 'First Flood',
              note: `The learning game: ${number(RULES.firstFloodFloods)} floods, without guild cards, prophecies or pledges. Start here.`,
            },
            {
              value: 'full',
              name: 'Full game',
              note: `${number(RULES.floods).replace(/^./, (c) => c.toUpperCase())} floods, with House powers, guild cards, prophecies and pledges.`,
            },
          ]}
          onChange={(value) => change({ full: value === 'full' })}
        />
        <div className="field">
          <span className="field-name">How many players?</span>
          <Stepper
            label="players"
            value={form.count}
            min={RULES.minPlayers}
            max={RULES.maxPlayers}
            onChange={(count) => change({ count })}
          />
        </div>
        <fieldset className="field seats">
          <legend>{form.together ? 'Players, in seat order' : 'You'}</legend>
          {form.seats.slice(0, shownSeats).map((seat, i) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: a seat is its place at the table
            <div className="seat-row" key={i}>
              <label>
                <span className={form.together ? 'unseen' : undefined}>{form.together ? `Name of player ${i + 1}` : 'Your name'}</span>
                <input
                  type="text"
                  autoComplete="off"
                  maxLength={NAME_LENGTH}
                  value={seat.name}
                  placeholder={seats[i]!.name}
                  onChange={(event) => changeSeat(i, { name: event.target.value })}
                />
              </label>
              <label>
                <span className={form.together ? 'unseen' : undefined}>{form.together ? `House of player ${i + 1}` : 'Your House'}</span>
                <select value={seat.house} onChange={(event) => changeSeat(i, { house: event.target.value as HouseId | '' })}>
                  <option value="">Any House</option>
                  {HOUSE_LIST.map((house) => (
                    <option key={house.id} value={house.id}>
                      {house.name}
                    </option>
                  ))}
                </select>
              </label>
              {form.together && i > 0 && <Tick label="Computer" checked={seat.bot} onChange={(bot) => changeSeat(i, { bot })} />}
            </div>
          ))}
        </fieldset>
        {seats.some((seat) => seat.bot) && (
          <Choices<Difficulty>
            label="Computer players"
            value={form.difficulty}
            options={DIFFICULTIES.map((id) => ({ value: id, name: DIFFICULTY_TEXT[id].name, note: DIFFICULTY_TEXT[id].text }))}
            onChange={(difficulty) => change({ difficulty })}
          />
        )}
        <details className="field more">
          <summary>More options</summary>
          {!form.full && (
            <Tick
              label="House powers"
              note="Each House has its own power. Leave this off for a first game."
              checked={form.powers}
              onChange={(powers) => change({ powers })}
            />
          )}
          <Tick
            label="Short Works"
            note={`One action each flood instead of ${number(RULES.worksRounds)}. Usual with ${RULES.largeTableFrom} or ${RULES.maxPlayers} players.`}
            checked={shortWorks}
            onChange={(on) => change({ shortWorks: on === large ? null : on })}
          />
          {large && (
            <Choices<PresetId>
              label="Rules"
              value={form.preset}
              options={(Object.keys(PRESETS) as PresetId[]).map((id) => ({ value: id, name: PRESETS[id].label, note: PRESETS[id].note }))}
              onChange={(preset) => change({ preset })}
            />
          )}
        </details>
        <Button tone="main" type="submit" className="start" why={problem}>
          Start the game
        </Button>
      </form>
    </main>
  );
}
