import { HOUSES, SCORE_SOURCE_NAMES, SCORE_SOURCES, TIMED_PHASES } from '@game/data';
import type { StoredHost } from './host.ts';
import { type Playtest, totalOf } from './playtest.ts';
import { KINDS, kindOf } from './results.ts';

type Cell = string | number | boolean | null | undefined;

/** Text that begins like a formula would be run by a spreadsheet, so it gets an apostrophe in front. */
const FORMULA = /^[=+\-@\t\r]/;

function cell(value: Cell): string {
  if (value === null || value === undefined) return '';
  if (typeof value === 'boolean') return value ? 'yes' : 'no';
  if (typeof value === 'number') return String(value);
  const text = FORMULA.test(value) ? `'${value}` : value;
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

/** One table, ready for any spreadsheet. It begins with the mark that makes Excel read the letters rightly. */
export function csv<T>(rows: readonly T[], columns: readonly [heading: string, value: (row: T) => Cell][]): string {
  const lines = [columns.map(([heading]) => cell(heading)), ...rows.map((row) => columns.map(([, value]) => cell(value(row))))];
  return `\ufeff${lines.map((line) => line.join(',')).join('\r\n')}\r\n`;
}

export const hostsCsv = (hosts: readonly StoredHost[]) =>
  csv(hosts, [
    ['Signed up', (host) => host.at],
    ['Name', (host) => host.name],
    ['Email', (host) => host.email],
    ['City', (host) => host.city],
    ['Usual group size', (host) => host.groupSize],
    ['Note', (host) => host.note],
    ['Agreed to', (host) => host.consent],
  ]);

/** What every table of games starts with, so that kinds can always be told apart. */
const GAME: [string, (playtest: Playtest) => Cell][] = [
  ['Game', (playtest) => playtest.id],
  ['Kind', (playtest) => KINDS[kindOf(playtest)].name],
  ['Demo data', (playtest) => playtest.demo],
  ['Date', (playtest) => playtest.date],
  ['Rules version', (playtest) => playtest.version],
  ['Game played', (playtest) => (playtest.mode === 'full' ? 'Full game' : 'First Flood')],
];

/** One row for each game. */
export const playtestsCsv = (playtests: readonly Playtest[]) =>
  csv(playtests, [
    ...GAME,
    ['City', (playtest) => playtest.city],
    ['Venue', (playtest) => playtest.venue],
    ['Host', (playtest) => playtest.host],
    ['Outside group', (playtest) => playtest.outside],
    ['Short Works', (playtest) => playtest.shortWorks],
    ['House powers', (playtest) => playtest.housePowers],
    ['Players', (playtest) => playtest.players.length],
    ['Computer players', (playtest) => playtest.players.filter((player) => player.bot).length],
    ['Computer level', (playtest) => playtest.level],
    ['Minutes', (playtest) => playtest.minutes],
    ['Cards turned over', (playtest) => playtest.cardsTurned],
    ['Cards turned the wrong way', (playtest) => playtest.cardsTurnedWrongly],
    ['Pledges made', (playtest) => playtest.pledgesMade],
    ['Pledges broken', (playtest) => playtest.pledgesBroken],
    ['Group asked to play again that week', (playtest) => playtest.groupAgain],
    [
      'Rules looked up or played wrongly',
      (playtest) => playtest.rules.map(({ rule, kind, note }) => [`${rule} ${kind}`, note].filter(Boolean).join(': ')).join('\n'),
    ],
    ['Would take out', (playtest) => playtest.remove.join('\n')],
    ['Exact words', (playtest) => playtest.quotes.join('\n')],
  ]);

/** One row for each player in each game. */
export const playersCsv = (playtests: readonly Playtest[]) =>
  csv(
    playtests.flatMap((playtest) => playtest.players.map((player, seat) => ({ playtest, player, seat }))),
    [
      ...GAME.map(([heading, value]): [string, (row: { playtest: Playtest }) => Cell] => [heading, ({ playtest }) => value(playtest)]),
      ['Seat', ({ seat }) => seat + 1],
      ['Name or initials', ({ player }) => player.name],
      ['Computer', ({ player }) => player.bot],
      ['Played before', ({ player }) => player.playedBefore],
      ['House', ({ player }) => player.house && HOUSES[player.house].name],
      ['First player', ({ playtest, seat }) => (playtest.firstPlayer === null ? null : playtest.firstPlayer === seat)],
      ['Won', ({ playtest, seat }) => (playtest.winners.length === 0 ? null : playtest.winners.includes(seat))],
      ['Total', ({ player }) => totalOf(player)],
      ...SCORE_SOURCES.map((source): [string, (row: { player: Playtest['players'][number] }) => Cell] => [
        SCORE_SOURCE_NAMES[source],
        ({ player }) => player.sources?.[source],
      ]),
      ['Enjoyment, 0 to 10', ({ player }) => player.enjoyment],
      ['Would play again this week', ({ player }) => player.again],
      ['Would pay, in rupees', ({ player }) => player.price],
    ],
  );

/** One row for each flood that was timed, in seconds. */
export const timesCsv = (playtests: readonly Playtest[]) =>
  csv(
    playtests.flatMap((playtest) => playtest.times.map((times, i) => ({ playtest, times, flood: i + 1 }))),
    [
      ...GAME.map(([heading, value]): [string, (row: { playtest: Playtest }) => Cell] => [heading, ({ playtest }) => value(playtest)]),
      ['Players', ({ playtest }) => playtest.players.length],
      ['Flood', ({ flood }) => flood],
      ...TIMED_PHASES.map(({ id, name }): [string, (row: { times: Playtest['times'][number] }) => Cell] => [
        `${name}, in seconds`,
        ({ times }) => times[id],
      ]),
    ],
  );
