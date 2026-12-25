import { PRODUCT_NAME } from '@game/data';
import { useEffect, useState } from 'react';
import { forgetGame, LocalGame, type LocalSetup, savedGame } from '../game/local.ts';
import { newId } from '../ids.ts';
import { useTitle } from '../parts/hooks.ts';
import { SiteHeader } from '../site/SiteHeader.tsx';
import { GameScreen } from './GameScreen.tsx';
import { NewGame } from './NewGame.tsx';
import { Opinion } from './Opinion.tsx';
import { SendGames } from './SendGames.tsx';
import { TableClock } from './TableClock.tsx';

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

  const begin = (setup: LocalSetup) => setGame(new LocalGame(setup, newId()));
  const leave = () => {
    game?.close();
    forgetGame();
    setGame(null);
  };

  if (!game) return <Setup onStart={begin} />;
  const afterwards = <Afterwards game={game} />;
  return (
    <GameScreen
      key={game.seed}
      session={game}
      you={game.alone ? game.setup.seats.findIndex((seat) => !seat.bot) : null}
      onAgain={() => begin(game.setup)}
      onLeave={leave}
      {...(game.alone
        ? { extras: { afterwards } }
        : {
            sharing: { uncover: game.uncover, look: game.askToLook, hide: game.stopLooking },
            extras: { parley: <TableClock />, afterwards },
          })}
    />
  );
}

function Afterwards({ game }: { game: LocalGame }) {
  const people = game.setup.seats.flatMap(({ bot, name }, seat) => (bot ? [] : [{ seat, name }]));
  return (
    <Opinion
      people={people}
      given={game.answered()}
      onSend={(seat, answers) => {
        game.answer(seat, answers);
        return true;
      }}
    >
      <SendGames game={game} />
    </Opinion>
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
