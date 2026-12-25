import { capital, number, ONE_SENTENCE, PRODUCT_NAME, RULES } from '@game/data';
import { useEffect } from 'react';
import { LESSON_MINUTES, LESSONS } from '../learn/lessons.ts';
import { useTitle } from '../parts/hooks.ts';
import { goToPart, Link } from '../router.tsx';
import { HostForm } from './HostForm.tsx';
import { Moments } from './Moments.tsx';
import { PrintIt } from './PrintIt.tsx';
import { PushDemo } from './PushDemo.tsx';
import { SiteFooter } from './SiteFooter.tsx';
import { SiteHeader } from './SiteHeader.tsx';

/** The public page: push the river first, then read about it. */
export function HomePage() {
  useTitle(PRODUCT_NAME);
  useEffect(goToPart, []);
  const r = RULES;
  return (
    <>
      <SiteHeader />
      <main className="home">
        <PushDemo />
        <section className="idea" aria-label="The idea">
          <p>{ONE_SENTENCE}</p>
        </section>
        <section className="page-part" aria-labelledby="flood-title">
          <h2 id="flood-title">One flood, in three steps</h2>
          <Moments />
          <p className="after-moments">
            {capital(number(r.floods))} floods make a game. The river remembers: every flood, it leans towards the bed it ran in last.
          </p>
        </section>
        <div className="page-part ways">
          <section aria-labelledby="play-title">
            <h2 id="play-title">Play it now</h2>
            <ul className="ways-list">
              <li>
                <Link to="/learn">Learn by playing</Link>
                <p>
                  {capital(number(LESSONS.length))} short lessons on the real board, in about {number(LESSON_MINUTES)} minutes.
                </p>
              </li>
              <li>
                <Link to="/play">Play against the computer</Link>
                <p>
                  {capital(number(r.minPlayers - 1))} to {number(r.maxPlayers - 1)} computer players, at three levels. Or share one screen,
                  and pass it round.
                </p>
              </li>
              <li>
                <Link to="/online">Play online with friends</Link>
                <p>Open a room and send them the link. Everyone plays on their own phone or laptop. Nobody needs an account.</p>
              </li>
            </ul>
          </section>
          <PrintIt />
        </div>
        <section className="host" id="host" tabIndex={-1} aria-labelledby="host-title">
          <div className="host-words">
            <h2 id="host-title">Host a test game</h2>
            <p>
              {PRODUCT_NAME} is in development, and we are looking for testers: people who will bring {number(r.minPlayers)} to{' '}
              {number(r.maxPlayers)} players together, play it once, and tell us plainly what went wrong.
            </p>
            <p>
              Computers have played thousands of simulated games of it. That shows the rules hold together. It cannot show whether the game
              is any fun.
            </p>
            <h3>What you would do</h3>
            <ol>
              <li>Print the first-table kit, or open a room online.</li>
              <li>Play one game. The host script gives you the words for teaching it.</li>
              <li>Write down what happened on the session sheet.</li>
            </ol>
          </div>
          <HostForm />
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
