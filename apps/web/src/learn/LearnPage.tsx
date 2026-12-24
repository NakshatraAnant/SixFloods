import { ACTION_TEXT, capital, HOUSE_LIST, number, PRODUCT_NAME, RULES } from '@game/data';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { Button } from '../parts/Button.tsx';
import { useTitle } from '../parts/hooks.ts';
import { Link, navigate } from '../router.tsx';
import { SiteHeader } from '../site/SiteHeader.tsx';
import { LessonGame } from './lessonGame.ts';
import { LessonScreen } from './LessonScreen.tsx';
import { LESSONS } from './lessons.ts';

/** The lessons. They open where the learner left off. */
export function LearnPage() {
  const [game] = useState(() => new LessonGame());
  const place = useSyncExternalStore(game.subscribe, game.getPlace);
  useEffect(() => {
    game.start();
    return () => game.close();
  }, [game]);
  return place.lesson < LESSONS.length ? <LessonScreen game={game} /> : <Finished onAgain={() => game.goTo(0)} />;
}

function Finished({ onAgain }: { onAgain: () => void }) {
  useTitle(`You know the river | ${PRODUCT_NAME}`);
  const r = RULES;
  return (
    <>
      <SiteHeader />
      <main className="lessons-done">
        <h1>Now you can play</h1>
        <p className="reading">
          First Flood, the learning game, is just what you have practised: {number(r.firstFloodFloods)} floods, and the most points win. You
          place your first {number(r.openingSteadings)} steadings yourself, for free.
        </p>
        <div className="button-row">
          <Button tone="main" onClick={() => navigate('/play')}>
            Play First Flood
          </Button>
          <Button onClick={onAgain}>Start the lessons again</Button>
        </div>
        <h2>What you have not met yet</h2>
        <dl className="not-met">
          <dt>More to do in Works</dt>
          <dd>
            Gather is free: {ACTION_TEXT.gather.text(r).replace(/^Take/, 'take')} Tithe turns {r.titheCost} grain into {r.tithePoints}{' '}
            points. You usually take {number(r.worksRounds)} actions in each flood, not one.
          </dd>
          <dt>Parley</dt>
          <dd>Before the cards are chosen, everyone talks. You can trade grain and promise anything. Nobody has to keep their word.</dd>
          <dt>The end</dt>
          <dd>When the last flood is over, the silt under your buildings and the grain you have left are worth points too.</dd>
          <dt>The full game</dt>
          <dd>
            {capital(number(r.floods))} floods, with powers for the {number(HOUSE_LIST.length)} Houses, guild cards, secret prophecies, and
            pledges that cost you if you break them.
          </dd>
        </dl>
        <p>
          <Link to="/rules">Read the rulebook</Link>
        </p>
      </main>
    </>
  );
}
