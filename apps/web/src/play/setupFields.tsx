import { DIFFICULTIES, DIFFICULTY_TEXT, type Difficulty } from '@game/bots';
import {
  capital,
  HOUSE_LIST,
  HOUSES,
  type HouseId,
  number,
  PRESETS,
  type PresetId,
  RULES,
  USUAL_VERSION,
  versionAt,
  versionsFor,
} from '@game/data';
import { Choices, Stepper, Tick } from '../parts/fields.tsx';

/** The choices that begin every new game, on one screen or online. */

export function GameChoice({ full, onChange }: { full: boolean; onChange: (full: boolean) => void }) {
  return (
    <Choices
      label="Which game?"
      value={full ? 'full' : 'first'}
      options={[
        {
          value: 'first',
          name: 'First Flood',
          note: `The learning game: ${number(RULES.firstFloodFloods)} floods, without guild cards, prophecies or pledges. Start here.`,
        },
        {
          value: 'full',
          name: 'Full game',
          note: `${capital(number(RULES.floods))} floods, with House powers, guild cards, prophecies and pledges.`,
        },
      ]}
      onChange={(value) => onChange(value === 'full')}
    />
  );
}

export function CountChoice({
  value,
  min = RULES.minPlayers,
  onChange,
}: {
  value: number;
  min?: number;
  onChange: (count: number) => void;
}) {
  return (
    <div className="field">
      <span className="field-name">How many players?</span>
      <Stepper label="players" less="Fewer" value={value} min={min} max={RULES.maxPlayers} onChange={onChange} />
    </div>
  );
}

export function DifficultyChoice({ value, onChange }: { value: Difficulty; onChange: (difficulty: Difficulty) => void }) {
  return (
    <Choices<Difficulty>
      label="Computer players"
      value={value}
      options={DIFFICULTIES.map((id) => ({ value: id, name: DIFFICULTY_TEXT[id].name, note: DIFFICULTY_TEXT[id].text }))}
      onChange={onChange}
    />
  );
}

export function PowersTick({ checked, onChange }: { checked: boolean; onChange: (on: boolean) => void }) {
  return (
    <Tick
      label="House powers"
      note="Each House has its own power. Leave this off for a first game."
      checked={checked}
      onChange={onChange}
    />
  );
}

/** Null follows the usual rule for the number of players. */
export function ShortWorksTick({
  value,
  players,
  onChange,
}: {
  value: boolean | null;
  players: number;
  onChange: (value: boolean | null) => void;
}) {
  const usual = players >= RULES.largeTableFrom;
  return (
    <Tick
      label="Short Works"
      note={`One action each flood instead of ${number(RULES.worksRounds)}. Usual with ${RULES.largeTableFrom} or ${RULES.maxPlayers} players.`}
      checked={value ?? usual}
      onChange={(on) => onChange(on === usual ? null : on)}
    />
  );
}

/** Shown only when another version of the rules would make a difference at this table. */
export function RulesChoice({ value, players, onChange }: { value: PresetId; players: number; onChange: (preset: PresetId) => void }) {
  const versions = versionsFor(players);
  if (versions.length < 2) return null;
  return (
    <Choices<PresetId>
      label="Rules"
      value={versionAt(value, players)}
      options={versions.map((id) => ({
        value: id,
        name: PRESETS[id].label,
        note: id === USUAL_VERSION ? 'The usual rules, as in the rulebook.' : PRESETS[id].note,
      }))}
      onChange={onChange}
    />
  );
}

/** What the House just chosen can do, before anyone has to play it. */
export function HousePower({
  house,
  powers,
  players,
  preset,
}: {
  house: HouseId | '';
  powers: boolean;
  players: number;
  preset: PresetId;
}) {
  if (!house) return null;
  const { title, power } = HOUSES[house];
  const { rules } = PRESETS[preset];
  return (
    <p className="note house-power">
      <strong>{title}.</strong>{' '}
      {powers
        ? `${power(rules, players)} Starts with ${rules.startingGrain[house]} grain.`
        : 'House powers are off, so this only chooses a colour and a mark.'}
    </p>
  );
}

/** A list of Houses with its own label, which can be left for screen readers alone. */
export function HouseSelect({
  label,
  hideLabel = false,
  className,
  value,
  taken = [],
  onChange,
}: {
  label: string;
  hideLabel?: boolean;
  className?: string;
  value: HouseId | '';
  /** Houses someone else has chosen. */
  taken?: HouseId[];
  onChange: (house: HouseId | '') => void;
}) {
  return (
    <label className={className}>
      <span className={hideLabel ? 'unseen' : undefined}>{label}</span>
      <select value={value} onChange={(event) => onChange(event.target.value as HouseId | '')}>
        <option value="">Any House</option>
        {HOUSE_LIST.map((house) => (
          <option key={house.id} value={house.id} disabled={taken.includes(house.id)}>
            {house.name}
          </option>
        ))}
      </select>
    </label>
  );
}
