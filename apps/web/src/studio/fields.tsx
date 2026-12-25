import { type ReactNode, useId, useState } from 'react';
import { Button } from '../parts/Button.tsx';
import { Choices } from '../parts/fields.tsx';
import { useSize } from '../parts/hooks.ts';

/** A question that may stay open: nobody asked, or nobody knows yet. */
export function YesNo({
  label,
  value,
  onChange,
  unknown = 'Not known',
}: {
  label: string;
  value: boolean | null;
  onChange: (value: boolean | null) => void;
  unknown?: string;
}) {
  return (
    <Choices
      label={label}
      value={value === null ? '' : value ? 'yes' : 'no'}
      options={[
        { value: 'yes', name: 'Yes' },
        { value: 'no', name: 'No' },
        { value: '', name: unknown },
      ]}
      onChange={(chosen) => onChange(chosen === '' ? null : chosen === 'yes')}
    />
  );
}

/** A number that may be left empty. What was typed stays as it is until it makes sense. */
export function NumberField({
  label,
  value,
  onChange,
  most,
  decimals = false,
  before,
  after,
  hideLabel = false,
}: {
  label: ReactNode;
  value: number | null;
  onChange: (value: number | null) => void;
  most: number;
  decimals?: boolean;
  before?: string;
  after?: string;
  hideLabel?: boolean;
}) {
  const id = useId();
  const [typed, setTyped] = useState<string | null>(null);
  const text = typed ?? (value === null ? '' : String(value));
  const read = (written: string): number | null | undefined => {
    const tidy = written.replace(/[\s,₹]/g, '');
    if (tidy === '') return null;
    const amount = Number(tidy);
    return Number.isFinite(amount) && amount >= 0 && amount <= most && (decimals || Number.isInteger(amount)) ? amount : undefined;
  };
  const wrong = read(text) === undefined;
  return (
    <div className="number-field">
      <label htmlFor={id} className={hideLabel ? 'unseen' : undefined}>
        {label}
      </label>
      <span className="number-box">
        {before && <span aria-hidden>{before}</span>}
        <input
          id={id}
          type="text"
          inputMode={decimals ? 'decimal' : 'numeric'}
          autoComplete="off"
          value={text}
          aria-invalid={wrong || undefined}
          aria-describedby={wrong ? `${id}-why` : undefined}
          onChange={(event) => {
            const written = event.target.value;
            const amount = read(written);
            // Half-typed numbers stay on screen. Only whole ones are kept.
            setTyped(amount !== undefined && String(amount ?? '') === written ? null : written);
            if (amount !== undefined) onChange(amount);
          }}
          onBlur={() => !wrong && setTyped(null)}
        />
        {after && <span aria-hidden>{after}</span>}
      </span>
      {wrong && (
        <span id={`${id}-why`} className="why">
          A {decimals ? '' : 'whole '}number up to {most.toLocaleString('en-IN')}
        </span>
      )}
    </div>
  );
}

/** A table that scrolls by itself where it is wider than the screen. Then the arrow keys can move it, too. */
export function ScrollTable({ label, children }: { label: string; children: ReactNode }) {
  const [ref, size] = useSize<HTMLDivElement>();
  const table = ref.current;
  const wide = size !== null && table !== null && table.scrollWidth > table.clientWidth;
  return (
    <div ref={ref} className="scroll-table" {...(wide && { role: 'region', 'aria-label': label, tabIndex: 0 })}>
      {children}
    </div>
  );
}

/** The first few of a long list, with the rest one tap away. */
export function FirstFew<T>({ items, few, children }: { items: T[]; few: number; children: (shown: T[]) => ReactNode }) {
  const [all, setAll] = useState(false);
  return (
    <>
      {children(all ? items : items.slice(0, few))}
      {!all && items.length > few && (
        <Button className="show-all" onClick={() => setAll(true)}>
          Show all {items.length}
        </Button>
      )}
    </>
  );
}

/** Deleting takes two taps, and says what will be gone. */
export function DeleteButton({ what, onDelete }: { what: string; onDelete: () => unknown }) {
  const [asking, setAsking] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  if (!asking)
    return (
      <Button tone="quiet" aria-label={`Delete ${what}`} onClick={() => setAsking(true)}>
        Delete
      </Button>
    );
  return (
    <span className="delete-ask">
      <span role="status">Delete {what} for good?</span>
      <Button
        onClick={async () => {
          const wrong = await onDelete();
          if (typeof wrong === 'string') setProblem(wrong);
        }}
      >
        Yes, delete
      </Button>
      <Button tone="quiet" onClick={() => setAsking(false)}>
        Keep
      </Button>
      {problem && (
        <span className="why" role="alert">
          {problem}
        </span>
      )}
    </span>
  );
}

/** Short texts, added one at a time. */
export function Remarks({
  label,
  add,
  items,
  longest,
  onChange,
}: {
  label: string;
  add: string;
  items: string[];
  longest: number;
  onChange: (items: string[]) => void;
}) {
  const [text, setText] = useState('');
  const keep = () => {
    if (text.trim()) onChange([...items, text.trim()]);
    setText('');
  };
  return (
    <div className="remarks">
      <label>
        <span className="field-name">{label}</span>
        <textarea rows={2} maxLength={longest} value={text} onChange={(event) => setText(event.target.value)} />
      </label>
      <Button onClick={keep} why={text.trim() ? null : 'Write something first.'}>
        {add}
      </Button>
      {items.length > 0 && (
        <ul>
          {items.map((item, i) => (
            <li key={`${i + 1} ${item}`}>
              <span>{item}</span>
              <Button tone="quiet" aria-label={`Take out “${item}”`} onClick={() => onChange(items.filter((_, other) => other !== i))}>
                Take out
              </Button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
