import { PRODUCT_NAME } from '@game/data';
import { useEffect, useState } from 'react';
import { forgetGame, LocalGame, type LocalSetup, savedGame } from '../game/local.ts';
import { useTitle } from '../parts/hooks.ts';
import { SiteHeader } from '../site/SiteHeader.tsx';
import { GameScreen } from './GameScreen.tsx';
import { NewGame } from './NewGame.tsx';
import { TableClock } from './TableClock.tsx';

/** Browsers offer `crypto.randomUUID` only on secure addresses, which a phone on the home network does not use. */
const newSeed = () => Array.from(crypto.getRandomValues(new Uint32Array(4)), (part) => part.toString(36)).join('-');

/** Solo and pass-and-play. A saved game opens by itself, exactly where it was. */
export function PlayPage() {
  const [game, setGame] = useState<LocalGame | null>(() => {
    const saved = savedGame();
    return saved ? LocalGame.resume(saved) : null;
  });

  useEffect(() => {
    game?.start();
    return () => game?.close();
  }, [game]);

  const begin = (setup: LocalSetup) => setGame(new LocalGame(setup, newSeed()));
  const leave = () => {
    game?.close();
    forgetGame();
    setGame(null);
  };

  if (!game) return <Setup onStart={begin} />;
  return (
    <GameScreen
      key={game.seed}
      session={game}
      you={game.alone ? game.setup.seats.findIndex((seat) => !seat.bot) : null}
      onAgain={() => begin(game.setup)}
      onLeave={leave}
      {...(game.alone
        ? {}
        : { sharing: { uncover: game.uncover, look: game.askToLook, hide: game.stopLooking }, extras: { parley: <TableClock /> } })}
    />
  );
}

function Setup({ onStart }: { onStart: (setup: LocalSetup) => void }) {
  useTitle(`New game | ${PRODUCT_NAME}`);
  return (
    <>
      <SiteHeader />
      <NewGame onStart={onStart} />
    </>
  );
}
