import { DIFFICULTIES } from '@game/bots';
import { DISTRICT_COUNT, GUILD, type GuildId, HOUSES, type HouseId, PRESETS, type PresetId, RULES, TIER_COUNT } from '@game/data';
import type { SeatAction } from '@game/engine';
import { CHAT_LENGTH, type ClientMessage, PARLEY_TIMES, TURN_TIMES } from '@game/online';
import { z } from 'zod';
import { answers, report } from '../playtests.ts';

/** Every message from a browser is checked here before anything else sees it. */

const keysOf = <T extends string>(record: Record<T, unknown>) => Object.keys(record) as [T, ...T[]];

const seat = z
  .int()
  .min(0)
  .max(RULES.maxPlayers - 1);
const tier = z.int().min(1).max(TIER_COUNT);
const district = z
  .int()
  .min(0)
  .max(DISTRICT_COUNT - 1);
const side = z.enum(['W', 'E']);
const grain = z.int().min(0).max(999);
const strength = z.int().min(1).max(99);
const id = z.int().min(0).max(1_000_000);
const bundle = z.strictObject({ grain, pledge: z.strictObject({ tier, side }).nullable() });

const action = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('place'), seat, district }),
  z.strictObject({ type: z.literal('settle'), seat, district }),
  z.strictObject({ type: z.literal('raise'), seat, district }),
  z.strictObject({ type: z.literal('embank'), seat, district }),
  z.strictObject({ type: z.literal('commission'), seat, slot: z.int().min(0).max(20), card: z.enum(keysOf<GuildId>(GUILD)) }),
  z.strictObject({ type: z.literal('tithe'), seat }),
  z.strictObject({ type: z.literal('gather'), seat, take: z.enum(['grain', 'cards']) }),
  z.strictObject({ type: z.literal('slide'), seat, from: district, to: district }),
  z.strictObject({ type: z.literal('freeLevee'), seat, district }),
  z.strictObject({ type: z.literal('skip'), seat }),
  z.strictObject({ type: z.literal('give'), seat, to: seat, grain }),
  z.strictObject({ type: z.literal('offer'), seat, to: seat, give: bundle, ask: bundle }),
  z.strictObject({ type: z.literal('answer'), seat, offer: id, accept: z.boolean() }),
  z.strictObject({ type: z.literal('withdraw'), seat, offer: id }),
  z.strictObject({ type: z.literal('pledge'), seat, to: seat, tier, side }),
  z.strictObject({ type: z.literal('ready'), seat, ready: z.boolean() }),
  z.strictObject({ type: z.literal('putCard'), seat, tier, strength, side }),
  z.strictObject({ type: z.literal('takeBack'), seat, tier }),
  z.strictObject({ type: z.literal('sluice'), seat, tier: tier.nullable() }),
  z.strictObject({ type: z.literal('lock'), seat }),
  z.strictObject({
    type: z.literal('commit'),
    seat,
    cards: z.array(z.strictObject({ strength, side }).nullable()).length(TIER_COUNT),
    sluice: tier.nullable(),
  }),
  z.strictObject({ type: z.literal('turnCard'), seat, tier }),
  z.strictObject({ type: z.literal('discard'), seat, cards: z.array(strength).max(60) }),
]);
/** Fails to compile if the engine learns an action that is missing above. */
export const everyAction = (known: SeatAction): z.infer<typeof action> => known;

const settings = z.strictObject({
  players: z.int().min(RULES.minPlayers).max(RULES.maxPlayers),
  fill: z.boolean(),
  mode: z.enum(['full', 'first-flood']),
  housePowers: z.boolean(),
  shortWorks: z.boolean().nullable(),
  difficulty: z.enum(DIFFICULTIES),
  preset: z.enum(keysOf<PresetId>(PRESETS)),
  parleySeconds: z.literal(PARLEY_TIMES),
  turnSeconds: z.literal(TURN_TIMES),
});

// Longer than any name can be, so that a name is trimmed rather than refused.
const name = z.string().max(100);
const code = z.string().max(20);

const message = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('create'), name }),
  z.strictObject({ type: z.literal('join'), code, name }),
  z.strictObject({ type: z.literal('rejoin'), code, key: z.string().max(60) }),
  z.strictObject({ type: z.literal('settings'), settings }),
  z.strictObject({ type: z.literal('house'), house: z.enum(keysOf<HouseId>(HOUSES)).nullable() }),
  z.strictObject({ type: z.literal('start') }),
  z.strictObject({ type: z.literal('again') }),
  z.strictObject({ type: z.literal('remove'), member: id }),
  z.strictObject({ type: z.literal('leave') }),
  z.strictObject({ type: z.literal('act'), action }),
  z.strictObject({ type: z.literal('seen'), step: id }),
  z.strictObject({ type: z.literal('chat'), to: id.nullable(), text: z.string().max(CHAT_LENGTH * 2) }),
  z.strictObject({ type: z.literal('report'), report }),
  z.strictObject({ type: z.literal('answers'), answers }),
]) satisfies z.ZodType<ClientMessage>;

/** Reads one message, or returns null if it is not exactly what it should be. */
export function readMessage(text: string): ClientMessage | null {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return null;
  }
  const result = message.safeParse(value);
  return result.success ? result.data : null;
}
