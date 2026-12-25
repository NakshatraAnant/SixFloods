import { ENJOYMENT_MAX, HOUSE_IDS, RULES, SCORE_SOURCES, type ScoreSource, TIMED_PHASES, type TimedPhase } from '@game/data';
import {
  type Answers,
  type GateNotes,
  impossible,
  leaders,
  PLACES,
  PLAYTEST_LIMITS,
  type Playtest,
  type ScreenReport,
  TROUBLES,
  totalOf,
} from '@game/records';
import { z } from 'zod';
import type { Store } from './store.ts';
import { paragraphs, spareLine } from './texts.ts';

const L = PLAYTEST_LIMITS;
const whole = (most: number) => z.int().min(0).max(most);
const seat = whole(RULES.maxPlayers - 1);
const each = <K extends string, T extends z.ZodType>(keys: readonly K[], value: T) =>
  z.strictObject(Object.fromEntries(keys.map((key) => [key, value])) as Record<K, T>);

const day = z
  .string()
  .refine((text) => /^\d{4}-\d\d-\d\d$/.test(text) && !Number.isNaN(Date.parse(text)), 'Write the date as year-month-day.');
const ruleId = z.string().regex(/^[a-z0-9-]{1,40}$/);
const seconds = z
  .number()
  .min(0)
  .max(L.minutes * 60);
const times = z
  .array(
    each(
      TIMED_PHASES.map((phase): TimedPhase => phase.id),
      seconds.nullable(),
    ),
  )
  .max(RULES.floods);
const id = z.string().regex(/^[A-Za-z0-9-]{16,40}$/);

const opinion = { enjoyment: whole(ENJOYMENT_MAX).nullable(), again: z.boolean().nullable(), price: whole(L.rupees).nullable() };

const playtest = z.strictObject({
  id,
  at: z.string().max(40),
  place: z.enum(PLACES),
  demo: z.boolean(),
  date: day,
  city: spareLine(L.line),
  venue: spareLine(L.line),
  host: spareLine(L.line),
  outside: z.boolean().nullable(),
  version: spareLine(L.line).pipe(z.string().min(1, 'Write which rules were used.')),
  mode: z.enum(['full', 'first-flood']),
  shortWorks: z.boolean(),
  housePowers: z.boolean(),
  firstPlayer: seat.nullable(),
  players: z
    .array(
      z.strictObject({
        name: spareLine(L.line),
        bot: z.boolean(),
        playedBefore: z.boolean().nullable(),
        house: z.enum(HOUSE_IDS).nullable(),
        sources: each<ScoreSource, z.ZodInt>(SCORE_SOURCES, whole(L.points)).nullable(),
        total: whole(L.points * SCORE_SOURCES.length).nullable(),
        ...opinion,
      }),
    )
    .min(RULES.minPlayers)
    .max(RULES.maxPlayers),
  winners: z.array(seat).max(RULES.maxPlayers),
  level: z.string().max(20).nullable(),
  times,
  minutes: z.number().min(0).max(L.minutes).nullable(),
  cardsTurned: whole(L.cards).nullable(),
  cardsTurnedWrongly: whole(L.cards).nullable(),
  pledgesMade: whole(L.pledges).nullable(),
  pledgesBroken: whole(L.pledges).nullable(),
  rules: z.array(z.strictObject({ rule: ruleId, kind: z.enum(TROUBLES), note: paragraphs(L.remark) })).max(L.troubles),
  groupAgain: z.boolean().nullable(),
  remove: z.array(paragraphs(L.remark)).max(L.remarks),
  quotes: z.array(paragraphs(L.remark)).max(L.remarks),
}) satisfies z.ZodType<Playtest>;

export const report = z.strictObject({
  times,
  seconds: seconds.nullable(),
  lookedUp: z.array(ruleId).max(L.troubles),
}) satisfies z.ZodType<ScreenReport>;

export const answers = z.strictObject({
  ...opinion,
  remove: paragraphs(L.remark),
  quote: paragraphs(L.remark),
}) satisfies z.ZodType<Answers>;

export const gateNotes = z.strictObject({
  id: z.literal('gate'),
  at: z.string().max(40),
  designerSigned: z.boolean(),
  designerDate: z.union([z.literal(''), day]),
  hours: z.record(day, z.number().min(0).max(168)).refine((hours) => Object.keys(hours).length <= 1000),
}) satisfies z.ZodType<GateNotes>;

/** What a game on a screen always knows, and what it must never hold. */
function wrongForScreen(game: Playtest): boolean {
  const { players, winners } = game;
  if (game.city || game.venue || game.host || players.some((player) => player.name)) return true;
  if (players.every((player) => player.bot)) return true;
  if (players.some((player) => !player.house || !player.sources || totalOf(player) !== player.total)) return true;
  const best = leaders(players);
  return winners.length === 0 || winners.some((seat) => !best.includes(seat));
}

export type Read = { playtest: Playtest } | { error: string };

function read(value: unknown, place: 'table' | 'screen'): Read {
  const result = playtest.safeParse(value);
  if (!result.success) {
    const [issue] = result.error.issues;
    return { error: `This record cannot be kept: ${issue?.path.join(', ') || 'it'} is not right. ${issue?.message ?? ''}`.trim() };
  }
  const { data } = result;
  const wrong =
    impossible(data) ??
    (data.place !== place || (place === 'screen' && wrongForScreen(data)) ? 'This is not a record of that kind.' : null);
  return wrong ? { error: wrong } : { playtest: data };
}

/** A game written down in the studio. */
export const readTable = (value: unknown) => read(value, 'table');
/** A game that a browser finished by itself. */
export const readScreen = (value: unknown) => read(value, 'screen');

/** Saves a record, or a newer edition of it. It keeps its place in the list and can never change its kind. */
export function keepPlaytest(store: Store, playtest: Playtest, demo: boolean): Playtest | null {
  const before = store.get<Playtest>('playtests', playtest.id);
  if (before && before.place !== playtest.place) return null;
  const kept = { ...playtest, demo, at: before?.at ?? new Date().toISOString() };
  store.put<Playtest>('playtests', kept);
  return kept;
}
