import { join } from 'node:path';
import { chooseStyles, createBot, spareNames } from '@game/bots';
import { RULES, TIMED_PHASES, type TimedPhase } from '@game/data';
import { applyInPlace, createGame, type GameMode, isAutomatic, nextInt, seedRng, shuffle, viewFor, waitingFor } from '@game/engine';
import {
  CONSENT_WORDS,
  dayOf,
  type FloodTimes,
  floodsIn,
  type GateNotes,
  mondayOf,
  type Place,
  type Playtest,
  recordOf,
  type RuleTrouble,
  type StoredHost,
  weeksBefore,
} from '@game/records';
import { printKey, studioKey } from './key.ts';
import { startLive } from './live.ts';
import { ENV_FILE, STORAGE } from './paths.ts';
import { chosenPort } from './server.ts';
import { openStore, SHELVES, type Store } from './store.ts';

/**
 * Fills a database of its own with invented games, so that the studio can be looked at before anyone has played.
 * The computer plays the games, and everything people would have said is made up. The real records are never touched.
 */
const FOLDER = join(STORAGE, 'demo');
/** Browsers keep unsent records by address, so the demo never uses the address of the real studio. */
const PORTS_APART = 100;

const rng = seedRng('demo');
const upTo = (most: number) => nextInt(rng, most + 1);
const between = (least: number, most: number) => least + upTo(most - least);
const oneOf = <T>(items: readonly T[]): T => items[nextInt(rng, items.length)]!;
const chance = (percent: number) => nextInt(rng, 100) < percent;

/** Plays one game between computer players and returns its record. */
function play(name: string, place: Place, players: number, mode: GameMode, bots: number[], ended: Date): Playtest {
  const state = createGame(
    { players: Array.from({ length: players }, (_, seat) => ({ name: `Seat ${seat + 1}` })), rules: RULES, mode },
    `demo-${name}`,
  );
  const seats = chooseStyles(players, 'normal', name).map((style, seat) =>
    createBot({ style, difficulty: 'normal', seed: `${name}-${seat}` }),
  );
  while (state.phase !== 'finished') {
    if (isAutomatic(state.phase)) {
      applyInPlace(state, { type: 'advance' });
      continue;
    }
    for (const seat of waitingFor(state)) {
      const action = seats[seat]!.act(viewFor(state, seat));
      if (!action) continue;
      applyInPlace(state, action);
      break;
    }
  }
  const times = Array.from({ length: floodsIn(mode) }, (_, flood) => invented(players, flood, place !== 'table'));
  const seconds = times.reduce((sum, each) => sum + TIMED_PHASES.reduce((all, { id }) => all + (each[id] ?? 0), 0), between(240, 900));
  return recordOf(viewFor(state, 0), {
    id: `demo-0000-0000-${name}`.padEnd(16, '0'),
    times,
    seconds,
    lookedUp: chance(30) ? [oneOf(STUMBLES)[0]] : [],
    ended,
    place: place === 'online' ? 'online' : 'screen',
    bots,
    level: 'normal',
  });
}

/** Seconds a table might take. The first flood is the slowest. */
function invented(players: number, flood: number, onScreens: boolean): FloodTimes {
  const slow = (1.5 - Math.min(flood, 3) * 0.17) * (onScreens ? 0.35 : 1);
  const about: Record<TimedPhase, number> = { works: players * 62, parley: 165, commit: 105, river: 95, harvest: 80 };
  const times = {} as FloodTimes;
  for (const { id } of TIMED_PHASES) times[id] = Math.round(about[id] * slow * (0.75 + upTo(50) / 100));
  return times;
}

const STUMBLES: [rule: string, note: string][] = [
  ['old-bed', 'Added it although the river stood somewhere else one tier up.'],
  ['old-bed', 'Forgot it in the first tier.'],
  ['levees', 'Thought a levee pulls the river towards itself.'],
  ['winners-pay', 'Threw away the losing cards as well.'],
  ['relief', 'Was not sure who gets it.'],
  ['ties', ''],
  ['silt', 'Counted the new silt before scoring.'],
  ['first-voice', ''],
  ['pledges', 'Asked whether a missing card breaks a pledge.'],
];
const REMARKS = [
  'I knew it would turn, and I still built there.',
  'Can we do one more flood?',
  'I had no idea what my cards were for until the second flood.',
  'That was my granary!',
  'You promised me west.',
  'The adding up takes too long.',
  'I want to be the Drowned next time.',
];
const TOO_MUCH = [
  'The guild cards. There was enough to think about.',
  'Tithe. Nobody used it.',
  'Two rounds of actions.',
  'Prophecies in the first game.',
];
/** Takes each remark at most `times` times, in no particular order. */
function supply<T>(items: readonly T[], times: number): () => T[] {
  const left = shuffle(rng, Array.from({ length: times }, () => [...items]).flat());
  return () => left.splice(0, 1);
}
const nextRemark = supply(REMARKS, 1);
const nextTooMuch = supply(TOO_MUCH, 3);
const PLACES: [city: string, venue: string][] = [
  ['Pune', 'Demo café'],
  ['Mumbai', 'Demo library'],
  ['Bengaluru', 'Demo games club'],
  ['Kolkata', 'A demo living room'],
];
const PRICES = [999, 1499, 1999, 2499, 2999, 3499, 3999, 4499];

/** Turns a game between computer players into what a founder might have written down at a table. */
function atTable(game: Playtest, day: Date): Playtest {
  const [city, venue] = oneOf(PLACES);
  const names = shuffle(rng, [...spareNames([])]);
  const cards = game.players.length * floodsIn(game.mode) * 4 + upTo(20);
  const rules = Array.from({ length: upTo(3) }, (): RuleTrouble => {
    const [rule, note] = oneOf(STUMBLES);
    return { rule, note, kind: chance(55) ? 'looked up' : 'played wrongly' };
  });
  return {
    ...game,
    place: 'table',
    date: dayOf(day),
    city,
    venue,
    host: 'Demo host',
    outside: chance(75),
    level: null,
    firstPlayer: 0,
    players: game.players.map((player, seat) => ({
      ...player,
      name: names[seat]!,
      playedBefore: chance(25),
      enjoyment: Math.min(10, between(4, 8) + upTo(2)),
      again: chance(72),
      price: oneOf(PRICES),
    })),
    cardsTurned: cards,
    cardsTurnedWrongly: chance(55) ? 0 : between(1, 3),
    rules,
    groupAgain: chance(90) ? chance(58) : null,
    remove: chance(25) ? nextTooMuch() : [],
    quotes: chance(20) ? nextRemark() : [],
  };
}

const DAY = 24 * 60 * 60 * 1000;

function fill(store: Store): void {
  for (const shelf of SHELVES) for (const { id } of store.all(shelf)) store.remove(shelf, id);
  const now = Date.now();
  const save = (game: Playtest) => store.put('playtests', { ...game, demo: true });
  const daysAgo = (days: number) => new Date(now - days * DAY);

  for (let i = 0; i < 56; i++) {
    const day = daysAgo(84 - i * 1.5);
    save(atTable(play(`t${i}`, 'table', oneOf([5, 6, 6, 6, 6, 7]), 'full', [], day), day));
  }
  for (let i = 0; i < 9; i++) {
    const day = daysAgo(90 - i * 7);
    save(atTable(play(`f${i}`, 'table', oneOf([4, 5, 6]), 'first-flood', [], day), day));
  }
  for (let i = 0; i < 24; i++)
    save(play(`s${i}`, 'screen', 6, chance(50) ? 'full' : 'first-flood', [1, 2, 3, 4, 5], daysAgo(40 - i * 1.5)));
  for (let i = 0; i < 7; i++) save(play(`o${i}`, 'online', 5, 'full', [], daysAgo(20 - i * 2)));

  const hosts: Omit<StoredHost, 'id' | 'at' | 'consent'>[] = [
    { name: 'Demo Person One', email: 'one@example.com', city: 'Pune', groupSize: '6', note: 'We meet every second Friday.' },
    { name: 'Demo Person Two', email: 'two@example.com', city: 'Kochi', groupSize: '4', note: '' },
    {
      name: 'Demo Person Three',
      email: 'three@example.com',
      city: 'Delhi',
      groupSize: '8 or more',
      note: 'A school club of twelve, so two tables.',
    },
  ];
  hosts.forEach((host, i) => {
    store.put<StoredHost>('hosts', { ...host, id: `demo-host-${i}`, at: daysAgo(i * 6 + 1).toISOString(), consent: CONSENT_WORDS });
  });

  const today = dayOf(new Date());
  const hours = [12, 27, 25, 31, 19];
  store.put<GateNotes>('studio', {
    id: 'gate',
    at: new Date().toISOString(),
    designerSigned: true,
    designerDate: dayOf(daysAgo(30)),
    hours: Object.fromEntries([mondayOf(today), ...weeksBefore(today, hours.length - 1)].map((monday, i) => [monday, hours[i]!])),
  });
}

const store = await openStore(FOLDER);
fill(store);
const key = studioKey(ENV_FILE);
await startLive({ store, key: key.key, demo: true }, chosenPort() + PORTS_APART);
console.log('This is the demo. Every game and person in its studio is invented, and it is kept apart from your real records.');
console.log('Open /studio on the address above, with the same key as your own studio.\n');
printKey(key, ENV_FILE);
