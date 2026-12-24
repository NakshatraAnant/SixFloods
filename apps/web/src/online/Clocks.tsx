import { RULES } from '@game/data';
import type { Seat } from '@game/engine';
import { useEffect, useRef, useState } from 'react';
import { sounds } from '../game/sound.ts';
import { usePlay } from '../play/context.tsx';
import { clockText } from '../play/TableClock.tsx';
import { type RoomClient, type ShownClock, useRoom } from './roomClient.ts';

/** Someone about to run out of time hears one knock. */
const LAST_SECONDS = 10;

/** Whole seconds left on the shared clock, or null while it is not running. */
function useTimeLeft(clock: ShownClock | null): number | null {
  const ends = clock?.ends ?? null;
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    if (ends === null) return;
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(timer);
  }, [ends]);
  const left = ends === null ? null : Math.max(0, Math.ceil((ends - now) / 1000));
  const warned = useRef(ends);
  useEffect(() => {
    if (left === null || left > LAST_SECONDS || left === 0 || warned.current === ends) return;
    warned.current = ends;
    sounds.wood();
  }, [left, ends]);
  return left;
}

/** The clock everyone in Parley shares. When it runs out, Parley is over. */
export function ParleyClock({ client }: { client: RoomClient }) {
  const { clock, room } = useRoom(client);
  const left = useTimeLeft(clock?.kind === 'parley' ? clock : null);
  const whole = room?.settings.parleySeconds ?? RULES.parleySeconds;
  return (
    <div className="table-clock">
      <p className="clock" role="timer" aria-label="Parley time left">
        {clockText(left ?? whole)}
      </p>
      <p>
        {left === null ? 'The clock starts when everyone has caught up.' : 'Parley ends when the time is up, or when everyone is done.'} It
        is better on a voice call.
      </p>
    </div>
  );
}

/** Time left for one decision, if the host has set a limit. */
export function TurnClock({ client }: { client: RoomClient }) {
  const { you, telling } = usePlay();
  const { clock } = useRoom(client);
  const turn = clock?.kind === 'turn' ? clock : null;
  const left = useTimeLeft(turn);
  if (!turn || left === null) return null;
  const mine = you !== null && turn.seats.includes(you);
  const whose = (seats: Seat[]) => (seats.length === 1 ? `${telling.names[seats[0]!]} has` : 'The others have');
  return (
    <p className={mine && left <= LAST_SECONDS ? 'turn-clock short' : 'turn-clock'} role="timer">
      {mine ? 'You have' : whose(turn.seats)} <strong>{clockText(left)}</strong> to decide.
    </p>
  );
}
