import { type ReactNode, useId } from 'react';

/** One choice from a few, as a row of buttons. */
export function Choices<T extends string | number>({
  label,
  value,
  options,
  onChange,
  hideLabel = false,
}: {
  label: string;
  value: T;
  options: { value: T; name: ReactNode; note?: string }[];
  onChange: (value: T) => void;
  hideLabel?: boolean;
}) {
  const note = options.find((option) => option.value === value)?.note;
  const group = useId();
  return (
    <fieldset className="field choices">
      <legend className={hideLabel ? 'unseen' : undefined}>{label}</legend>
      <div className="choice-row">
        {options.map((option) => (
          <label key={option.value} className={option.value === value ? 'choice on' : 'choice'}>
            <input type="radio" name={group} checked={option.value === value} onChange={() => onChange(option.value)} />
            <span>{option.name}</span>
          </label>
        ))}
      </div>
      {note && <p className="note">{note}</p>}
    </fieldset>
  );
}

export function Tick({
  label,
  note,
  checked,
  onChange,
  disabled = false,
}: {
  label: ReactNode;
  note?: ReactNode;
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <label className={disabled ? 'tick-field off' : 'tick-field'}>
      <input type="checkbox" checked={checked} disabled={disabled} onChange={(event) => onChange(event.target.checked)} />
      <span>
        {label}
        {note && <span className="note">{note}</span>}
      </span>
    </label>
  );
}

/** A number set with two large buttons. Easier than typing on a phone. */
export function Stepper({
  label,
  less = 'Less',
  value,
  min = 0,
  max,
  onChange,
  unit = '',
}: {
  label: string;
  /** "Fewer", for things that are counted. */
  less?: 'Less' | 'Fewer';
  value: number;
  min?: number;
  max: number;
  onChange: (value: number) => void;
  unit?: string;
}) {
  return (
    // biome-ignore lint/a11y/useSemanticElements: a fieldset cannot sit inside a line of text
    <span className="stepper" role="group" aria-label={label}>
      <button type="button" aria-label={`${less} ${label}`} disabled={value <= min} onClick={() => onChange(value - 1)}>
        −
      </button>
      <output aria-live="polite">
        {value}
        {unit && <span className="unit"> {unit}</span>}
      </output>
      <button type="button" aria-label={`More ${label}`} disabled={value >= max} onClick={() => onChange(value + 1)}>
        +
      </button>
    </span>
  );
}
