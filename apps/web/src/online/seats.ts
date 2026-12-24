import { ROOM_HOURS } from '@game/online';
import { readSaved, save } from '../store.ts';

/** The rooms this browser has a seat in. The key is what gives the seat back after a lost connection. */
interface SavedSeat {
  key: string;
  at: number;
}

const KEY = 'rooms';
const NAME = 'online-name';

function readSeats(): Record<string, SavedSeat> {
  const oldest = Date.now() - ROOM_HOURS * 3_600_000 * 2;
  return Object.fromEntries(Object.entries(readSaved<Record<string, SavedSeat>>(KEY) ?? {}).filter(([, seat]) => seat.at > oldest));
}

export function savedKey(code: string): string | null {
  return readSeats()[code]?.key ?? null;
}

export function saveKey(code: string, key: string): void {
  save(KEY, { ...readSeats(), [code]: { key, at: Date.now() } });
}

export function forgetKey(code: string): void {
  const { [code]: _gone, ...rest } = readSeats();
  save(KEY, rest);
}

/** The name used last time, so that it need not be typed again. */
export const lastName = () => readSaved<string>(NAME) ?? '';
export const saveName = (name: string) => save(NAME, name);
