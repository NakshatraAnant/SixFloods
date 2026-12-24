import { useState } from 'react';
import { sounds } from '../game/sound.ts';
import { Button } from '../parts/Button.tsx';
import { useEverySecond } from '../parts/hooks.ts';
import { usePlay } from './context.tsx';

export const clockText = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;

/** The Parley clock for a table sharing one screen. It reminds people; it never cuts them off. */
export function TableClock() {
  const { shown } = usePlay();
  const [left, setLeft] = useState(shown.view.rules.parleySeconds);
  const [running, setRunning] = useState(true);
  useEverySecond(running && left > 0, () => {
    if (left === 1) sounds.wood();
    setLeft((now) => Math.max(0, now - 1));
  });
  return (
    <div className="table-clock">
      <p className="clock" role="timer" aria-label="Parley time left">
        {clockText(left)}
      </p>
      <p>{left === 0 ? 'Time is up. Finish what you are saying.' : 'Everyone may talk. Nobody may show a card.'}</p>
      <div className="button-row">
        <Button tone="quiet" onClick={() => setLeft((now) => now + 60)}>
          One more minute
        </Button>
        {left > 0 && (
          <Button tone="quiet" onClick={() => setRunning(!running)}>
            {running ? 'Stop the clock' : 'Start the clock'}
          </Button>
        )}
      </div>
    </div>
  );
}
