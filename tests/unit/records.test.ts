import { SCORE_SOURCES } from '@game/data';
import { applyAction, viewFor } from '@game/engine';
import {
  actionsPerFlood,
  brokenPledges,
  csv,
  dayOf,
  differs,
  editions,
  emptyPlayer,
  emptyPlaytest,
  FEWEST_APPEARANCES,
  flips,
  GATE,
  type GateLine,
  type GateNotes,
  gateBoard,
  hostsCsv,
  impossible,
  isEdition,
  kindOf,
  leaders,
  median,
  mondayOf,
  noNotes,
  noTimes,
  opinions,
  pace,
  type PlayerRecord,
  type Playtest,
  playersCsv,
  playtestsCsv,
  rateOf,
  recordOf,
  type ScreenFacts,
  SEATS,
  standings,
  stumbles,
  timed,
  timesCsv,
  totalOf,
  weeksBefore,
  withAnswers,
} from '@game/records';
import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { randomAction, randomGame } from '../randomPlay.ts';

/** A game at a table with `count` players, of which one seat won. */
function game(id: string, count: number, changes: Partial<Playtest> = {}, players: Partial<PlayerRecord>[] = []): Playtest {
  const blank = emptyPlaytest(id, '2026-12-01', count);
  return {
    ...blank,
    at: '2026-12-01T10:00:00.000Z',
    players: blank.players.map((player, i) => ({ ...player, ...players[i] })),
    ...changes,
  };
}

function playToTheEnd(count: number, seed: string) {
  let { state, rng } = randomGame(count, seed);
  while (state.phase !== 'finished') {
    const result = applyAction(state, randomAction(state, rng));
    if (!result.ok) throw new Error(result.reason);
    state = result.state;
  }
  return state;
}

const FACTS: ScreenFacts = {
  id: 'abc',
  ended: new Date(2026, 11, 25, 0, 30),
  place: 'screen',
  bots: [1, 2, 3],
  level: 'normal',
  times: [{ works: 60, parley: 30, commit: 40, river: 12, harvest: 9 }],
  seconds: 754,
  lookedUp: ['ties'],
};

describe('The record of a game on screens', () => {
  it('is filled in from the finished game, without a single name', () => {
    for (const count of [4, 6, 8]) {
      const state = playToTheEnd(count, `record-${count}`);
      const record = recordOf(viewFor(state, 0), FACTS);
      expect(record.players).toHaveLength(count);
      record.players.forEach((player, seat) => {
        expect(player.name).toBe('');
        expect(player.house).toBe(state.players[seat]!.house);
        expect(totalOf(player)).toBe(state.players[seat]!.points);
        expect(player.total).toBe(state.players[seat]!.points);
        expect(player.bot).toBe(FACTS.bots.includes(seat));
      });
      const text = JSON.stringify(record);
      for (const player of state.players) expect(text).not.toContain(player.name);
      expect(record).toMatchObject({
        place: 'screen',
        demo: false,
        mode: state.config.mode,
        minutes: 12.6,
        winners: state.result!.winners,
      });
      expect(record.date).toBe('2026-12-25');
      expect(record.rules).toEqual([{ rule: 'ties', kind: 'looked up', note: '' }]);
      expect(record.pledgesMade).toBe(state.config.pledges ? state.pledges.length : null);
    }
  });

  it('is only made once a game is over', () => {
    const { state } = randomGame(4, 'unfinished');
    expect(() => recordOf(viewFor(state, 0), FACTS)).toThrow('finished');
  });

  it('takes what one player says afterwards, and leaves the others as they were', () => {
    const before = recordOf(viewFor(playToTheEnd(4, 'answers'), 0), FACTS);
    const after = withAnswers(before, 0, { enjoyment: 8, again: true, price: 2500, remove: 'Tithe', quote: '' });
    expect(after.players[0]).toMatchObject({ enjoyment: 8, again: true, price: 2500 });
    expect(after.players.slice(1)).toEqual(before.players.slice(1));
    expect(after.remove).toEqual(['Tithe']);
    expect(after.quotes).toEqual([]);
  });
});

describe('A game written down by hand', () => {
  it('finds the leaders only when every total is known', () => {
    const totals = (...values: (number | null)[]) => values.map((total) => ({ ...emptyPlayer(), total }));
    expect(leaders(totals(30, 41, 41, 12))).toEqual([1, 2]);
    expect(leaders(totals(30, null, 41, 12))).toEqual([]);
  });

  it('adds points by source, which count before a total written by hand', () => {
    const sources = Object.fromEntries(SCORE_SOURCES.map((source, i) => [source, i])) as Record<(typeof SCORE_SOURCES)[number], number>;
    expect(totalOf({ sources, total: 3 })).toBe((SCORE_SOURCES.length * (SCORE_SOURCES.length - 1)) / 2);
    expect(totalOf({ sources: null, total: 3 })).toBe(3);
  });

  it('finds what cannot be true, and says so', () => {
    expect(impossible(game('a', 4))).toBeNull();
    expect(impossible(game('a', 4, { winners: [4] }))).toMatch(/not at the table/);
    expect(impossible(game('a', 4, { firstPlayer: 4 }))).toMatch(/not at the table/);
    expect(impossible(game('a', 4, { cardsTurned: 80, cardsTurnedWrongly: 81 }))).toMatch(/wrong way/);
    expect(impossible(game('a', 4, { cardsTurned: null, cardsTurnedWrongly: 3 }))).toBeNull();
    expect(impossible(game('a', 4, { pledgesMade: 1, pledgesBroken: 2 }))).toMatch(/pledges/);
    const twice = game('a', 4);
    twice.players[0]!.house = twice.players[1]!.house = 'varrun';
    expect(impossible(twice)).toMatch(/same House/);
  });

  it('counts Works actions by the rules, and adds up what was timed', () => {
    expect(actionsPerFlood(game('a', 6, { shortWorks: false }))).toBe(12);
    expect(actionsPerFlood(game('a', 8, { shortWorks: true }))).toBe(8);
    expect(timed([])).toBeNull();
    expect(timed([noTimes(), { ...noTimes(), works: 60, river: 20 }])).toBe(80);
  });
});

describe('Results', () => {
  it('never puts different kinds of game together', () => {
    expect(kindOf(game('a', 4))).toBe('table');
    expect(kindOf(game('a', 4, { place: 'online' }))).toBe('people');
    expect(kindOf(game('a', 4, { place: 'screen' }, [{}, { bot: true }]))).toBe('mixed');
  });

  it('says there are too few games below 40 appearances', () => {
    const games = (n: number) => Array.from({ length: n }, (_, i) => game(`g${i}`, 4, { winners: [i % 4] }, [{ house: 'kesh' }]));
    const kesh = (n: number) => standings(games(n), (player) => player.house, ['kesh'])[0]!;
    expect(FEWEST_APPEARANCES).toBe(40);
    expect(kesh(39)).toMatchObject({ n: 39, enough: false });
    expect(kesh(40)).toMatchObject({ n: 40, enough: true, wins: 10, rate: 0.25, fair: 0.25 });
  });

  it('shares a shared win, and compares with an even share of each table', () => {
    const games = [game('a', 4, { winners: [0, 1] }), game('b', 8, { winners: [0] })];
    const [first, second, third] = standings(games, (_, seat) => seat, SEATS);
    expect(first).toMatchObject({ n: 2, wins: 1.5, rate: 0.75 });
    expect(first!.fair).toBeCloseTo((1 / 4 + 1 / 8) / 2);
    expect(second).toMatchObject({ n: 2, wins: 0.5 });
    expect(third).toMatchObject({ n: 2, wins: 0 });
  });

  it('leaves out games without a known winner', () => {
    expect(standings([game('a', 4)], (_, seat) => seat, [0])[0]).toMatchObject({ n: 0, enough: false });
  });

  it('counts people and computer players apart', () => {
    const games = [game('a', 4, { place: 'screen', winners: [1] }, [{ house: 'kesh' }, { house: 'varrun', bot: true }])];
    const people = standings(games, (player) => (player.bot ? null : player.house), ['kesh', 'varrun']);
    expect(people.map((each) => each.n)).toEqual([1, 0]);
  });

  it('gives an interval that holds the true share and narrows with more games', () => {
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 5000 }), fc.double({ min: 0, max: 1, noNaN: true }), (n, share) => {
        const wins = Math.round(n * share);
        const few = rateOf(wins, n);
        const many = rateOf(wins * 10, n * 10);
        return (
          few.low >= 0 &&
          few.high <= 1 &&
          few.low <= few.rate + 1e-12 &&
          few.high >= few.rate - 1e-12 &&
          many.high - many.low < few.high - few.low
        );
      }),
      { numRuns: 500 },
    );
    expect(rateOf(0, 0)).toMatchObject({ low: 0, high: 1 });
    expect(differs(rateOf(50, 100), rateOf(500, 1000))).toBe(false);
    expect(differs(rateOf(20, 100), rateOf(500, 1000))).toBe(true);
  });

  it('gives the middle game, flood and action at each table size', () => {
    const flood = (works: number) => ({ works, parley: 100, commit: 60, river: 40, harvest: 50 });
    const games = [
      game('a', 6, { minutes: 100, times: [flood(240), { ...flood(480), parley: null }] }),
      game('b', 6, { minutes: 130, times: [flood(360)] }),
      game('c', 4, { minutes: null }),
    ];
    expect(pace(games)).toEqual([
      { players: 4, games: 1, minutes: null, flood: null, action: null },
      // Floods of 490 and 610 seconds; the one without a Parley time is left out. Twelve actions in each flood.
      { players: 6, games: 2, minutes: 115, flood: 550, action: 30 },
    ]);
    expect(median([])).toBeNull();
  });

  it('asks only people for their opinion', () => {
    const answers = { enjoyment: 9, again: true, price: 5000 };
    const heard = opinions([game('a', 4, {}, [answers, { ...answers, bot: true }, { enjoyment: 5, again: false, price: 1000 }, {}])]);
    expect(heard.enjoyment[9]).toBe(1);
    expect(heard.enjoyed).toBe(7);
    expect(heard.again).toMatchObject({ rate: 0.5, n: 2 });
    expect(heard.prices).toEqual([1000, 5000]);
  });

  it('puts the rules that go wrong most first', () => {
    const wrong = (rule: string, note = '') => ({ rule, kind: 'played wrongly', note }) as const;
    const asked = (rule: string) => ({ rule, kind: 'looked up', note: '' }) as const;
    const games = [
      game('a', 4, { rules: [asked('ties'), wrong('old-bed', 'Used in flood 1'), wrong('old-bed')] }),
      game('b', 4, { rules: [asked('ties'), wrong('old-bed')] }),
    ];
    expect(stumbles(games)).toEqual([
      { rule: 'old-bed', lookedUp: 0, wrong: 3, games: 2, notes: ['Used in flood 1'] },
      { rule: 'ties', lookedUp: 2, wrong: 0, games: 2, notes: [] },
    ]);
  });

  it('counts wrong flips and broken pledges only where both numbers were written down', () => {
    const games = [
      game('a', 4, { cardsTurned: 80, cardsTurnedWrongly: 2, pledgesMade: 4, pledgesBroken: 1 }),
      game('b', 4, { cardsTurned: null, cardsTurnedWrongly: 9, pledgesMade: 4, pledgesBroken: null }),
    ];
    expect(flips(games)).toMatchObject({ n: 80, rate: 0.025 });
    expect(brokenPledges(games)).toMatchObject({ n: 4, rate: 0.25 });
  });

  it('keeps rules versions and kinds of game apart', () => {
    const version = '1.0';
    const games = [
      game('a', 4, { version }),
      game('b', 4, { version }),
      game('c', 4, { version, mode: 'full' }),
      game('d', 4, { version: '1.1-candidate', mode: 'full' }),
    ];
    expect(editions(games)).toEqual([
      { version: '1.0', mode: 'first-flood', games: 2 },
      { version: '1.0', mode: 'full', games: 1 },
      { version: '1.1-candidate', mode: 'full', games: 1 },
    ]);
    expect(games.filter(isEdition({ version: '1.0', mode: 'full' })).map((each) => each.id)).toEqual(['c']);
  });
});

describe('The Gate 1 board', () => {
  const TODAY = '2026-12-25';
  const line = (games: Playtest[], id: GateLine['id'], notes: GateNotes = noNotes()) =>
    gateBoard(games, notes, TODAY).find((each) => each.id === id)!;
  const many = (n: number, make: (i: number) => Playtest) => Array.from({ length: n }, (_, i) => make(i));

  it('begins with nothing met and nothing claimed', () => {
    const board = gateBoard([], noNotes(), TODAY);
    expect(board).toHaveLength(6);
    for (const each of board) expect(each.state).toBe('none');
    for (const each of board) expect(each.bar?.value ?? null).toBeNull();
  });

  it('counts outside groups that were asked, and stops below 35%', () => {
    const groups = (yes: number, n: number) => many(n, (i) => game(`g${i}`, 6, { outside: true, groupAgain: i < yes }));
    expect(line(groups(5, 9), 'again').state).toBe('early');
    expect(line(groups(5, 10), 'again').state).toBe('met');
    expect(line(groups(4, 10), 'again').state).toBe('short');
    expect(line(groups(3, 10), 'again').state).toBe('stop');
    const friends = many(20, (i) => game(`f${i}`, 6, { outside: false, groupAgain: true }));
    expect(line(friends, 'again').state).toBe('none');
    expect(line([...groups(3, 10), ...friends], 'again').state).toBe('stop');
  });

  it('times only full games at six players', () => {
    const full = (minutes: number) => (i: number) => game(`t${minutes}-${i}`, 6, { mode: 'full', minutes });
    expect(line([...many(3, full(100)), ...many(2, full(170))], 'length')).toMatchObject({ state: 'met', now: '100 minutes' });
    expect(line([...many(2, full(100)), ...many(3, full(111))], 'length').state).toBe('short');
    expect(
      line(
        many(9, (i) => game(`x${i}`, 6, { mode: 'first-flood', minutes: 50 })),
        'length',
      ).state,
    ).toBe('none');
    expect(
      line(
        many(9, (i) => game(`x${i}`, 5, { mode: 'full', minutes: 50 })),
        'length',
      ).state,
    ).toBe('none');
  });

  it('wants fewer than 2% of cards turned the wrong way', () => {
    const cards = (cardsTurned: number, cardsTurnedWrongly: number) =>
      line([game('a', 6, { cardsTurned, cardsTurnedWrongly })], 'flips').state;
    expect(cards(400, 0)).toBe('early');
    expect(cards(1000, 19)).toBe('met');
    expect(cards(1000, 20)).toBe('short');
  });

  it('counts players who would pay the price or more', () => {
    const prices = (buyers: number, n: number) =>
      many(n, (i) => game(`p${i}`, 4, {}, [{ price: i < buyers ? GATE.price.rupees : GATE.price.rupees - 1 }]));
    expect(line(prices(11, 30), 'price').state).toBe('met');
    expect(line(prices(10, 30), 'price').state).toBe('short');
    expect(line(prices(29, 29), 'price').state).toBe('early');
  });

  it('counts only games at a table', () => {
    const screens = many(40, (i) =>
      game(
        `s${i}`,
        6,
        { place: 'online', mode: 'full', outside: true, groupAgain: true, minutes: 30, cardsTurned: 90, cardsTurnedWrongly: 0 },
        [{ price: 9000 }],
      ),
    );
    for (const each of gateBoard(screens, noNotes(), TODAY)) expect(each.state).toBe('none');
  });

  it('knows weeks by their Monday, and wants four whole ones in a row', () => {
    // The 25th of December 2026 is a Friday.
    expect(mondayOf(TODAY)).toBe('2026-12-21');
    expect(mondayOf('2026-12-21')).toBe('2026-12-21');
    expect(mondayOf('2026-12-27')).toBe('2026-12-21');
    const weeks = weeksBefore(TODAY, 4);
    expect(weeks).toEqual(['2026-12-14', '2026-12-07', '2026-11-30', '2026-11-23']);
    const notes = (hours: number[]) => ({ ...noNotes(), hours: Object.fromEntries(hours.map((each, i) => [weeks[i]!, each])) });
    expect(line([], 'hours', notes([25, 25, 26, 40])).state).toBe('met');
    expect(line([], 'hours', notes([25, 24, 26, 40]))).toMatchObject({ state: 'short', now: 'Kept in 3 of the last 4 whole weeks' });
    expect(line([], 'hours', notes([25, 25])).state).toBe('early');
    // This week is not over, so it does not count yet.
    expect(line([], 'hours', { ...noNotes(), hours: { '2026-12-21': 30 } }).state).toBe('none');
  });

  it('takes the founder’s word that the designer has signed', () => {
    expect(line([], 'designer', { ...noNotes(), designerSigned: true, designerDate: '2026-12-20' })).toMatchObject({
      state: 'met',
      basis: 'On 20 December 2026.',
    });
  });

  it('uses the day where it runs, not the day in London', () => {
    expect(dayOf(new Date(2026, 0, 5, 0, 10))).toBe('2026-01-05');
  });
});

/** Reads a table back, the way a spreadsheet does. */
function readCsv(text: string): string[][] {
  const rows: string[][] = [[]];
  let cell = '';
  let quoted = false;
  for (let i = 1; i < text.length; i++) {
    const letter = text[i]!;
    if (quoted) {
      if (letter !== '"') cell += letter;
      else if (text[i + 1] === '"') {
        cell += '"';
        i++;
      } else quoted = false;
    } else if (letter === '"') quoted = true;
    else if (letter === ',') {
      rows.at(-1)!.push(cell);
      cell = '';
    } else if (letter === '\r') {
      rows.at(-1)!.push(cell);
      cell = '';
      rows.push([]);
      i++;
    } else cell += letter;
  }
  return rows.slice(0, -1);
}

describe('Tables for a spreadsheet', () => {
  it('come back exactly as they were, except that nothing can run as a formula', () => {
    fc.assert(
      fc.property(fc.array(fc.tuple(fc.string(), fc.string()), { minLength: 1 }), (rows) => {
        const read = readCsv(
          csv(rows, [
            ['One', (row) => row[0]],
            ['Two', (row) => row[1]],
          ]),
        );
        const safe = (text: string) => (/^[=+\-@\t\r]/.test(text) ? `'${text}` : text);
        return JSON.stringify(read) === JSON.stringify([['One', 'Two'], ...rows.map((row) => row.map(safe))]);
      }),
      { numRuns: 300 },
    );
    expect(csv([{ text: '=HYPERLINK("http://example.com")' }], [['A', (row) => row.text]])).toContain(
      `"'=HYPERLINK(""http://example.com"")"`,
    );
  });

  it('hold every sign-up, game, player and flood, with the kind of game on every row', () => {
    const host = {
      id: 'h',
      at: '2026-12-01T10:00:00.000Z',
      name: 'Rao, Mira',
      email: 'mira@example.com',
      city: 'Pune',
      groupSize: '5',
      note: 'One\nTwo',
      consent: 'Yes',
    } as const;
    expect(readCsv(hostsCsv([host]))[1]).toEqual([host.at, host.name, host.email, host.city, host.groupSize, host.note, host.consent]);

    const played = game('a', 4, { winners: [1], firstPlayer: 0, times: [{ ...noTimes(), works: 90 }], quotes: ['Again!'], demo: true }, [
      { name: 'M' },
      { house: 'kesh', total: 31 },
    ]);
    const online = game('b', 4, { place: 'online' });
    expect(readCsv(playtestsCsv([played, online])).map((row) => row.slice(0, 3))).toEqual([
      ['Game', 'Kind', 'Demo data'],
      ['a', 'At a table', 'yes'],
      ['b', 'On screens, people only', 'no'],
    ]);
    const players = readCsv(playersCsv([played]));
    expect(players).toHaveLength(5);
    const heading = players[0]!;
    const cell = (row: number, name: string) => players[row]![heading.indexOf(name)];
    expect([cell(2, 'House'), cell(2, 'Won'), cell(2, 'Total'), cell(1, 'Won'), cell(1, 'Total'), cell(1, 'First player')]).toEqual([
      'Kesh',
      'yes',
      '31',
      'no',
      '',
      'yes',
    ]);
    expect(readCsv(timesCsv([played]))[1]!.slice(-7)).toEqual(['4', '1', '90', '', '', '', '']);
  });
});
