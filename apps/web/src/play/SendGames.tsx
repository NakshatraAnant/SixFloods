import type { LocalGame } from '../game/local.ts';
import { takeBack, useOutbox } from '../outbox.ts';
import { Tick } from '../parts/fields.tsx';
import { ask } from '../server.ts';
import { changeSettings, useSettings } from '../settings.ts';

/** Says what happens to the record of a finished game, and lets anyone refuse. */
export function SendGames({ game }: { game?: LocalGame }) {
  const { sendGames } = useSettings();
  const { waiting } = useOutbox();
  const id = game?.record()?.id;
  const change = (send: boolean) => {
    changeSettings({ sendGames: send });
    if (send) game?.send();
    else if (id) {
      takeBack(id);
      void ask('/api/games/forget', { id });
    }
  };
  return (
    <>
      <Tick
        label="Send the scores and timings of finished games on this device to the people making the game"
        note="Never a name. What you write is sent only if you answer the questions."
        checked={sendGames}
        onChange={change}
      />
      {id && (
        <p role="status">
          {!sendGames
            ? 'Nothing about this game is kept outside this browser.'
            : waiting.some((each) => each.playtest.id === id)
              ? 'The server does not answer. This game will be sent when it does.'
              : 'This game has been sent.'}
        </p>
      )}
    </>
  );
}
