import { count } from '@game/data';
import { longDate, type Playtest } from './playtest.ts';
import { median, percent, type Rate, rateOf } from './rates.ts';
import { flips } from './results.ts';

/** What has to be true before the next stage, as the founder set it. */
export const GATE = {
  /** Share of outside groups that ask to play again in the same week. */
  again: { wanted: 0.5, stop: 0.35 },
  /** The middle full game at this many players must take no longer than this. */
  length: { minutes: 110, players: 6 },
  /** Share of cards turned the wrong way must stay under this. */
  flips: { under: 0.02 },
  /** Share of players who would buy at this price, after playing. */
  price: { wanted: 0.35, rupees: 3999 },
  /** Hours the founder keeps for the game each week. */
  hours: { wanted: 25 },
} as const;

/** Fewer than this and a share can still swing either way, so the board says so. My choice: see DECISIONS.md. */
export const FEWEST = { groups: 10, games: 5, players: 30, cards: 500 } as const;
/** How many whole weeks in a row the founder's hours must have been kept. */
export const WEEKS_WATCHED = 4;

/** What only the founder can say. */
export interface GateNotes {
  id: 'gate';
  at: string;
  designerSigned: boolean;
  /** The day the designer signed, as year-month-day. */
  designerDate: string;
  /** Hours by week, under the date of its Monday. */
  hours: Record<string, number>;
}

export const noNotes = (): GateNotes => ({ id: 'gate', at: '', designerSigned: false, designerDate: '', hours: {} });

/** `none`: nothing recorded yet. `early`: on the right or wrong side, but on too little evidence. */
export type GateState = 'none' | 'early' | 'met' | 'short' | 'stop';

export interface GateLine {
  id: 'again' | 'length' | 'flips' | 'price' | 'designer' | 'hours';
  title: string;
  state: GateState;
  /** Where things stand now, in words. */
  now: string;
  /** The numbers behind it. */
  basis: string;
  /** For a bar: where things stand and where they should be, on one scale. */
  bar: { value: number | null; low?: number; high?: number; goal: number; stop?: number; most: number } | null;
}

function stateOf(good: boolean, stop: boolean, n: number, fewest: number): GateState {
  if (n === 0) return 'none';
  if (n < fewest) return 'early';
  return good ? 'met' : stop ? 'stop' : 'short';
}

const range = (rate: Rate) => `With this many, the true figure is most likely between ${percent(rate.low)} and ${percent(rate.high)}.`;

/** The Monday of the week that holds a day, as year-month-day. */
export function mondayOf(day: string): string {
  const date = new Date(`${day}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() - ((date.getUTCDay() + 6) % 7));
  return date.toISOString().slice(0, 10);
}

/** The Mondays of the last whole weeks before `today`, the latest first. */
export function weeksBefore(today: string, weeks: number): string[] {
  const monday = new Date(`${mondayOf(today)}T12:00:00Z`);
  return Array.from({ length: weeks }, () => {
    monday.setUTCDate(monday.getUTCDate() - 7);
    return monday.toISOString().slice(0, 10);
  });
}

/** Where each condition of the gate stands. Only games played at a table count. */
export function gateBoard(all: readonly Playtest[], notes: GateNotes, today: string): GateLine[] {
  const tables = all.filter((playtest) => playtest.place === 'table');

  const answered = tables.filter((playtest) => playtest.outside === true && playtest.groupAgain !== null);
  const again = rateOf(answered.filter((playtest) => playtest.groupAgain).length, answered.length);

  const { players, minutes } = GATE.length;
  const lengths = tables.flatMap((playtest) =>
    playtest.mode === 'full' && playtest.players.length === players && playtest.minutes ? [playtest.minutes] : [],
  );
  const middle = median(lengths);

  const wrong = flips(tables);

  const prices = tables.flatMap((playtest) => playtest.players.flatMap((player) => player.price ?? []));
  const buyers = rateOf(prices.filter((price) => price >= GATE.price.rupees).length, prices.length);

  const weeks = weeksBefore(today, WEEKS_WATCHED).map((monday) => notes.hours[monday] ?? null);
  const kept = weeks.filter((hours) => hours !== null && hours >= GATE.hours.wanted).length;
  const logged = weeks.filter((hours) => hours !== null).length;

  return [
    {
      id: 'again',
      title: `At least ${percent(GATE.again.wanted)} of outside groups ask to play again the same week`,
      state: stateOf(again.rate >= GATE.again.wanted, again.rate < GATE.again.stop, again.n, FEWEST.groups),
      now: again.n === 0 ? 'No outside group has been asked yet' : `${percent(again.rate)} asked to play again`,
      basis:
        again.n === 0
          ? `Stop below ${percent(GATE.again.stop)}.`
          : `${answered.filter((playtest) => playtest.groupAgain).length} of ${count(again.n, 'group')}. Stop below ${percent(GATE.again.stop)}. ${range(again)}`,
      bar: {
        value: again.n === 0 ? null : again.rate,
        low: again.low,
        high: again.high,
        goal: GATE.again.wanted,
        stop: GATE.again.stop,
        most: 1,
      },
    },
    {
      id: 'length',
      title: `The middle full game at ${players} players takes ${minutes} minutes or less`,
      state: stateOf(middle !== null && middle <= minutes, false, lengths.length, FEWEST.games),
      now: middle === null ? `No timed full game at ${players} players yet` : `${Math.round(middle)} minutes`,
      basis:
        middle === null
          ? 'It needs the minutes of the whole game.'
          : `The middle of ${count(lengths.length, 'game')}, from ${Math.round(Math.min(...lengths))} to ${Math.round(Math.max(...lengths))} minutes.`,
      bar: { value: middle, goal: minutes, most: minutes * 2 },
    },
    {
      id: 'flips',
      title: `Fewer than ${percent(GATE.flips.under)} of cards are turned the wrong way`,
      state: stateOf(wrong.rate < GATE.flips.under, false, wrong.n, FEWEST.cards),
      now: wrong.n === 0 ? 'No cards counted yet' : `${percent(wrong.rate)} turned the wrong way`,
      basis:
        wrong.n === 0
          ? 'It needs the number of cards turned over, and how many went wrong.'
          : `${Math.round(wrong.rate * wrong.n)} of ${count(wrong.n, 'card')}. ${range(wrong)}`,
      bar: {
        value: wrong.n === 0 ? null : wrong.rate,
        low: wrong.low,
        high: wrong.high,
        goal: GATE.flips.under,
        most: GATE.flips.under * 5,
      },
    },
    {
      id: 'price',
      title: `At least ${percent(GATE.price.wanted)} would buy at ₹${GATE.price.rupees.toLocaleString('en-IN')} after playing`,
      state: stateOf(buyers.rate >= GATE.price.wanted, false, buyers.n, FEWEST.players),
      now: buyers.n === 0 ? 'Nobody has named a price yet' : `${percent(buyers.rate)} would pay that much`,
      basis:
        buyers.n === 0
          ? 'It counts players who name that price or a higher one.'
          : `${Math.round(buyers.rate * buyers.n)} of ${count(buyers.n, 'player')} named that price or a higher one. ${range(buyers)}`,
      bar: { value: buyers.n === 0 ? null : buyers.rate, low: buyers.low, high: buyers.high, goal: GATE.price.wanted, most: 1 },
    },
    {
      id: 'designer',
      title: 'The designer has signed',
      state: notes.designerSigned ? 'met' : 'none',
      now: notes.designerSigned ? 'Signed' : 'Not signed yet',
      basis: notes.designerSigned && notes.designerDate ? `On ${longDate(notes.designerDate)}.` : 'Tick it here when it is done.',
      bar: null,
    },
    {
      id: 'hours',
      title: `${GATE.hours.wanted} founder hours a week are kept`,
      state: logged === 0 ? 'none' : kept === WEEKS_WATCHED ? 'met' : logged < WEEKS_WATCHED ? 'early' : 'short',
      now: logged === 0 ? 'No whole week written down yet' : `Kept in ${kept} of the last ${WEEKS_WATCHED} whole weeks`,
      basis: `Write down the hours of each week below. ${WEEKS_WATCHED} whole weeks in a row count as kept.`,
      bar: null,
    },
  ];
}
