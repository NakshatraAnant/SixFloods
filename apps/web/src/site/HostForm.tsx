import { CONSENT_WORDS, GROUP_SIZES, type GroupSize, HOST_LENGTHS, type HostProblems } from '@game/records';
import { type FormEvent, useEffect, useRef, useState } from 'react';
import { Button } from '../parts/Button.tsx';
import { Link } from '../router.tsx';
import { ask, NO_ANSWER } from '../server.ts';

const EMPTY = { name: '', email: '', city: '', groupSize: '' as GroupSize | '', note: '', consent: false };
type Answers = typeof EMPTY;

/** Offering to host a test game. The server checks the answers and says what is missing. */
export function HostForm() {
  const [answers, setAnswers] = useState(EMPTY);
  const [problems, setProblems] = useState<HostProblems>({});
  const [trouble, setTrouble] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [saved, setSaved] = useState<{ id: string; name: string } | null>(null);
  const form = useRef<HTMLFormElement>(null);

  // The first question that needs another look takes the focus.
  useEffect(() => {
    if (Object.keys(problems).length > 0) form.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
  }, [problems]);

  const set = (change: Partial<Answers>) => setAnswers((now) => ({ ...now, ...change }));
  const send = async (event: FormEvent) => {
    event.preventDefault();
    if (sending) return;
    setSending(true);
    setTrouble(null);
    const answer = await ask<{ id?: string; problems?: HostProblems; error?: string }>('/api/hosts', answers);
    setSending(false);
    if (answer?.ok && answer.body.id) {
      setSaved({ id: answer.body.id, name: answers.name.trim() });
      return;
    }
    setProblems(answer?.body.problems ?? {});
    if (!answer?.body.problems) setTrouble(answer?.body.error ?? NO_ANSWER);
  };

  if (saved) return <Thanks {...saved} onGone={() => setSaved(null)} />;

  const text = (field: 'name' | 'email' | 'city', label: string, type: string, autoComplete: string) => (
    <label className="question">
      <span className="field-name">{label}</span>
      <input
        type={type}
        autoComplete={autoComplete}
        maxLength={HOST_LENGTHS[field]}
        value={answers[field]}
        onChange={(event) => set({ [field]: event.target.value })}
        aria-invalid={problems[field] ? true : undefined}
        aria-describedby={problems[field] ? `host-${field}` : undefined}
      />
      <Problem id={`host-${field}`} text={problems[field]} />
    </label>
  );

  return (
    <form className="host-form" ref={form} onSubmit={send} noValidate aria-label="Offer to host a test game">
      <div className="question-pair">
        {text('name', 'Your name', 'text', 'name')}
        {text('city', 'City or town', 'text', 'address-level2')}
      </div>
      {text('email', 'Email', 'email', 'email')}
      <fieldset className="question" aria-describedby={problems.groupSize ? 'host-groupSize' : undefined}>
        <legend className="field-name">How many of you usually play?</legend>
        <div className="choice-row">
          {GROUP_SIZES.map((size, i) => (
            <label key={size} className={answers.groupSize === size ? 'choice on' : 'choice'}>
              <input
                type="radio"
                name="groupSize"
                checked={answers.groupSize === size}
                onChange={() => set({ groupSize: size })}
                aria-invalid={problems.groupSize && i === 0 ? true : undefined}
              />
              <span>{size}</span>
            </label>
          ))}
        </div>
        <Problem id="host-groupSize" text={problems.groupSize} />
      </fieldset>
      <label className="question">
        <span className="field-name">Anything we should know? You can leave this empty.</span>
        <textarea rows={3} maxLength={HOST_LENGTHS.note} value={answers.note} onChange={(event) => set({ note: event.target.value })} />
        <Problem id="host-note" text={problems.note} />
      </label>
      <div>
        <label className="tick-field">
          <input
            type="checkbox"
            checked={answers.consent}
            onChange={(event) => set({ consent: event.target.checked })}
            aria-invalid={problems.consent ? true : undefined}
            aria-describedby={problems.consent ? 'host-consent' : undefined}
          />
          <span>{CONSENT_WORDS}</span>
        </label>
        <Problem id="host-consent" text={problems.consent} />
      </div>
      <div className="button-row">
        <button type="submit" className="button main" aria-disabled={sending || undefined}>
          {sending ? 'Saving' : 'Offer to host'}
        </button>
        {trouble && (
          <p className="why" role="alert">
            {trouble}
          </p>
        )}
      </div>
      <p className="note">
        You can <Link to="/delete-my-data">delete your details</Link> whenever you like.
      </p>
    </form>
  );
}

function Problem({ id, text }: { id: string; text: string | undefined }) {
  return text ? (
    <span className="why" id={id}>
      {text}
    </span>
  ) : null;
}

function Thanks({ id, name, onGone }: { id: string; name: string; onGone: () => void }) {
  const box = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<'saved' | 'gone' | 'failed'>('saved');
  useEffect(() => box.current?.focus(), []);
  const forget = async () => setState((await ask('/api/hosts/forget', { id }))?.ok ? 'gone' : 'failed');
  return (
    <div className="host-form thanks" ref={box} tabIndex={-1} role="status">
      {state === 'gone' ? (
        <>
          <h3>Your details are deleted</h3>
          <p>Nothing you wrote is kept.</p>
          <div className="button-row">
            <Button onClick={onGone}>Fill in the form again</Button>
          </div>
        </>
      ) : (
        <>
          <h3>Thank you, {name}</h3>
          <p>
            Your details are saved. This site sends no email, so do not wait for one to confirm it. If there is a test that suits you, one
            of us will write to you.
          </p>
          <p>You do not have to wait for us, either. Print the kit or open a room, and play.</p>
          <div className="button-row">
            <Button onClick={forget}>Delete my details</Button>
            {state === 'failed' && <p className="why">{NO_ANSWER}</p>}
          </div>
        </>
      )}
    </div>
  );
}
