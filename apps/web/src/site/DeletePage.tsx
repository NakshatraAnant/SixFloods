import { PRODUCT_NAME } from '@game/data';
import { type FormEvent, useState } from 'react';
import { Button } from '../parts/Button.tsx';
import { useTitle } from '../parts/hooks.ts';
import { SendGames } from '../play/SendGames.tsx';
import { ask, NO_ANSWER } from '../server.ts';
import { forgetEverything } from '../store.ts';
import { SiteFooter } from './SiteFooter.tsx';
import { SiteHeader } from './SiteHeader.tsx';

/** What is kept about a visitor, and how to have it deleted. */
export function DeletePage() {
  useTitle(`Delete my data | ${PRODUCT_NAME}`);
  const [email, setEmail] = useState('');
  const [answer, setAnswer] = useState<{ good: boolean; text: string } | null>(null);
  const [cleared, setCleared] = useState(false);

  const send = async (event: FormEvent) => {
    event.preventDefault();
    const reply = await ask<{ error?: string }>('/api/hosts/forget', { email });
    if (reply?.ok) {
      setEmail('');
      setAnswer({ good: true, text: 'Done. Anything we kept under that address is deleted.' });
    } else setAnswer({ good: false, text: reply?.body.error ?? NO_ANSWER });
  };

  return (
    <>
      <SiteHeader />
      <main className="plain-page">
        <h1>Delete my data</h1>
        <section>
          <h2>If you offered to host</h2>
          <p>
            We keep what you wrote in the form: your name, email address, city, group size and note, with the date. Only the people making
            the game can read it. Nothing is passed on.
          </p>
          <form onSubmit={send} noValidate>
            <label className="question">
              <span className="field-name">The email address you gave</span>
              <input
                type="email"
                autoComplete="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                aria-describedby="deleted"
              />
            </label>
            <button type="submit" className="button main">
              Delete my details
            </button>
          </form>
          <p id="deleted" role="status" className={answer && !answer.good ? 'why' : 'prompt'}>
            {answer?.text}
          </p>
        </section>
        <section>
          <h2>If you have finished a game here</h2>
          <p>
            When a game ends, we keep its record: the Houses, the scores, how long each step took and which rules were opened. If you
            answered the questions afterwards, we keep your answers too. We never keep names or messages, so we cannot tell which record is
            yours. You can stop your games on this device from being sent.
          </p>
          <SendGames />
        </section>
        <section>
          <h2>On this device</h2>
          <p>Your unfinished game, your place in the lessons and your settings are kept in this browser. We cannot see them.</p>
          <Button
            onClick={() => {
              forgetEverything();
              setCleared(true);
            }}
          >
            Delete them from this browser
          </Button>
          <p role="status" className="prompt">
            {cleared && 'Done. This browser has forgotten your games and settings.'}
          </p>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
