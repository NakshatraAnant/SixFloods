import { ENJOYMENT_MAX, PLAYTEST_WORDS } from '@game/data';
import type { Seat } from '@game/engine';
import { type Answers, PLAYTEST_LIMITS } from '@game/records';
import { type FormEvent, type ReactNode, useId, useState } from 'react';
import { Button } from '../parts/Button.tsx';
import { Choices } from '../parts/fields.tsx';

const EMPTY = { enjoyment: null, again: null, price: '', remove: '', quote: '' };
type Typed = Omit<Answers, 'price'> & { price: string };

const MARKS = Array.from({ length: ENJOYMENT_MAX + 1 }, (_, mark) => ({ value: mark, name: String(mark) }));

/** What people say once a game is over. Nobody has to answer, and every question can be left out. */
export function Opinion({
  people,
  given,
  onSend,
  children,
}: {
  people: { seat: Seat; name: string }[];
  given: readonly Seat[];
  /** False if it could not be sent. */
  onSend: (seat: Seat, answers: Answers) => boolean;
  /** What has been kept about this game. */
  children: ReactNode;
}) {
  const [asking, setAsking] = useState(false);
  const [seat, setSeat] = useState(people[0]!.seat);
  const [typed, setTyped] = useState<Typed>(EMPTY);
  const [why, setWhy] = useState<string | null>(null);
  /** Sent just now. Whoever shows this may only hear of it later. */
  const [sent, setSent] = useState<Seat[]>([]);
  const field = useId();
  const change = (patch: Partial<Typed>) => {
    setTyped({ ...typed, ...patch });
    setWhy(null);
  };
  const answered = (seat: Seat) => given.includes(seat) || sent.includes(seat);
  const left = people.filter((person) => !answered(person.seat));

  const send = (event: FormEvent) => {
    event.preventDefault();
    const { price, ...rest } = typed;
    const rupees = price.trim() === '' ? null : Number(price.replace(/[\s,₹]/g, ''));
    if (rupees !== null && (!Number.isInteger(rupees) || rupees < 0 || rupees > PLAYTEST_LIMITS.rupees))
      return setWhy('Write the price as a whole number of rupees, such as 1500.');
    if (rest.enjoyment === null && rest.again === null && rupees === null && !rest.remove.trim() && !rest.quote.trim())
      return setWhy('Answer at least one question first.');
    if (!onSend(seat, { ...rest, price: rupees })) return;
    setTyped(EMPTY);
    setSent([...sent, seat]);
    const next = left.find((person) => person.seat !== seat);
    if (next) setSeat(next.seat);
    setAsking(next !== undefined);
  };

  return (
    <section className="opinion" aria-labelledby={`${field}-title`}>
      <h3 id={`${field}-title`}>What did you think?</h3>
      {!asking ? (
        <>
          <p>
            {left.length === 0
              ? 'Thank you. Your answers have been added to the record of this game, without your name.'
              : 'This game is still being tested. Five short questions help the people making it, and you can leave out any of them.'}
          </p>
          <Button onClick={() => setAsking(true)}>{left.length === 0 ? 'Answer again' : 'Answer the questions'}</Button>
        </>
      ) : (
        <form onSubmit={send}>
          {people.length > 1 && (
            <Choices
              label="Who is answering?"
              value={seat}
              options={people.map((person) => ({
                value: person.seat,
                name: answered(person.seat) ? `${person.name}, answered` : person.name,
              }))}
              onChange={setSeat}
            />
          )}
          <div className="marks">
            <Choices
              label={PLAYTEST_WORDS.enjoyment}
              value={typed.enjoyment ?? -1}
              options={MARKS}
              onChange={(enjoyment) => change({ enjoyment })}
            />
          </div>
          <Choices
            label={PLAYTEST_WORDS.again}
            value={typed.again === null ? '' : typed.again ? 'yes' : 'no'}
            options={[
              { value: 'yes', name: 'Yes' },
              { value: 'no', name: 'No' },
            ]}
            onChange={(again) => change({ again: again === 'yes' })}
          />
          <label className="question">
            <span className="field-name">{PLAYTEST_WORDS.price}</span>
            <input
              className="short"
              inputMode="numeric"
              value={typed.price}
              maxLength={9}
              onChange={(event) => change({ price: event.target.value })}
            />
          </label>
          <label className="question">
            <span className="field-name">{PLAYTEST_WORDS.remove}</span>
            <textarea
              rows={2}
              maxLength={PLAYTEST_LIMITS.remark}
              value={typed.remove}
              onChange={(event) => change({ remove: event.target.value })}
            />
          </label>
          <label className="question">
            <span className="field-name">Anything else, in your own words</span>
            <textarea
              rows={2}
              maxLength={PLAYTEST_LIMITS.remark}
              value={typed.quote}
              onChange={(event) => change({ quote: event.target.value })}
            />
          </label>
          {why && (
            <p className="why" role="alert">
              {why}
            </p>
          )}
          <div className="button-row">
            <button type="submit" className="button main">
              Send my answers
            </button>
            <Button tone="quiet" onClick={() => setAsking(false)}>
              Not now
            </Button>
          </div>
        </form>
      )}
      <div className="note">{children}</div>
    </section>
  );
}
