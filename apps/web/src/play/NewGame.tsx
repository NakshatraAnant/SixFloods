import { type Difficulty, spareNames } from '@game/bots';
import { type HouseId, type PresetId, RULES, USUAL_VERSION, versionAt } from '@game/data';
import { NAME_LENGTH } from '@game/online';
import { useState } from 'react';
import type { LocalSetup } from '../game/local.ts';
import { Button } from '../parts/Button.tsx';
import { Choices, Tick } from '../parts/fields.tsx';
import { lessonLeftAt } from '../learn/lessonGame.ts';
import { LESSON_MINUTES } from '../learn/lessons.ts';
import { Link } from '../router.tsx';
import { readSaved, save } from '../store.ts';
import {
  CountChoice,
  DifficultyChoice,
  GameChoice,
  HousePower,
  HouseSelect,
  PowersTick,
  RulesChoice,
  ShortWorksTick,
} from './setupFields.tsx';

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

const FRESH: Form = {
  together: false,
  full: false,
  count: 5,
  seats: Array.from({ length: RULES.maxPlayers }, () => ({ name: '', bot: false, house: '' as const })),
  difficulty: 'easy',
  powers: false,
  shortWorks: null,
  preset: USUAL_VERSION,
};

/** Fills in what was left blank. Seat 1 is always a person. */
function seatsOf(form: Form): { name: string; bot: boolean; house?: HouseId }[] {
  const seats = form.seats.slice(0, form.count);
  const spare = spareNames(seats.map((seat) => seat.name));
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

/** Lessons for anyone new, before a form full of choices. */
function LessonsFirst() {
  const [left] = useState(lessonLeftAt);
  return (
    <p className="new-game-other">
      {left === null ? (
        <>
          New here? <Link to="/learn">Learn by playing</Link>, in about {LESSON_MINUTES} minutes.
        </>
      ) : (
        <>
          You stopped in lesson {left + 1}. <Link to="/learn">Carry on with the lessons</Link>.
        </>
      )}
    </p>
  );
}

export function NewGame({ onStart }: { onStart: (setup: LocalSetup) => void }) {
  const [form, setForm] = useState<Form>(() => ({ ...FRESH, ...readSaved<Partial<Form>>(KEY) }));
  const change = (patch: Partial<Form>) => setForm((now) => ({ ...now, ...patch }));
  const changeSeat = (at: number, patch: Partial<SeatForm>) =>
    change({ seats: form.seats.map((seat, i) => (i === at ? { ...seat, ...patch } : seat)) });
  const shortWorks = form.shortWorks ?? form.count >= RULES.largeTableFrom;
  const powers = form.full || form.powers;
  const preset = versionAt(form.preset, form.count);
  const problem = problemWith(form);
  const shownSeats = form.together ? form.count : 1;
  const seats = seatsOf(form);

  const start = () => {
    save(KEY, form);
    onStart({
      seats,
      mode: form.full ? 'full' : 'first-flood',
      housePowers: powers,
      shortWorks,
      difficulty: form.difficulty,
      preset,
    });
  };

  return (
    <main className="new-game">
      <h1>New game</h1>
      <LessonsFirst />
      <p className="new-game-other">
        To play with friends on their own phones or computers, <Link to="/online">open an online room</Link>.
      </p>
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
        <GameChoice full={form.full} onChange={(full) => change({ full })} />
        <CountChoice value={form.count} onChange={(count) => change({ count })} />
        <fieldset className="field seats">
          <legend>{form.together ? 'Players, in seat order' : 'You'}</legend>
          {form.seats.slice(0, shownSeats).map((seat, i) => (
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
              <HouseSelect
                label={form.together ? `House of player ${i + 1}` : 'Your House'}
                hideLabel={form.together}
                value={seat.house}
                onChange={(house) => changeSeat(i, { house })}
              />
              {form.together && i > 0 && <Tick label="Computer" checked={seat.bot} onChange={(bot) => changeSeat(i, { bot })} />}
              <HousePower house={seat.house} powers={powers} players={form.count} preset={preset} />
            </div>
          ))}
        </fieldset>
        {seats.some((seat) => seat.bot) && <DifficultyChoice value={form.difficulty} onChange={(difficulty) => change({ difficulty })} />}
        <details className="field more">
          <summary>More options</summary>
          {!form.full && <PowersTick checked={form.powers} onChange={(powers) => change({ powers })} />}
          <ShortWorksTick value={form.shortWorks} players={form.count} onChange={(shortWorks) => change({ shortWorks })} />
          <RulesChoice value={form.preset} players={form.count} onChange={(preset) => change({ preset })} />
        </details>
        <Button tone="main" type="submit" className="start" why={problem}>
          Start the game
        </Button>
      </form>
    </main>
  );
}
