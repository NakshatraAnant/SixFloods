import { districtAt, forTable, GUILD, OMENS, step, type DistrictId, type GuildId, type HouseId, type Side } from '@game/data';
import type { Commit, District, Player, PublicState, PushPart, Seat, TierReveal } from './types.ts';

/** Reads a list entry that the rules guarantee is there. */
export function must<T>(value: T | null | undefined, what: string): T {
  if (value === undefined || value === null) throw new Error(`Missing ${what}.`);
  return value;
}

export function playerAt(s: PublicState, seat: Seat): Player {
  return must(s.players[seat], `player ${seat}`);
}

export function districtOf(s: PublicState, district: DistrictId): District {
  return must(s.board[district], `district ${district}`);
}

/** True when House powers are in play and this seat has that House. */
export function hasPower(s: PublicState, seat: Seat, house: HouseId): boolean {
  return s.config.housePowers && s.players[seat]?.house === house;
}

export function seatWithPower(s: PublicState, house: HouseId): Seat | null {
  if (!s.config.housePowers) return null;
  const seat = s.players.findIndex((p) => p.house === house);
  return seat < 0 ? null : seat;
}

export function guildCount(player: Player, card: GuildId): number {
  let total = 0;
  for (const held of player.guild) if (held === card) total++;
  return total;
}

export function slotLimit(s: PublicState): number {
  return forTable(s.rules, s.players.length).slots;
}

export function pieceIn(place: District, seat: Seat) {
  for (const piece of place.pieces) if (piece.owner === seat) return piece;
  return null;
}

export function piecesOnBoard(s: PublicState, seat: Seat): number {
  let total = 0;
  for (const place of s.board) if (pieceIn(place, seat)) total++;
  return total;
}

/** What a Settle costs this seat in this district right now. */
export function settleCost(s: PublicState, seat: Seat, district: DistrictId): number {
  const r = s.rules;
  const player = playerAt(s, seat);
  let cost = r.settleBaseCost + districtOf(s, district).silt;
  cost -= r.tenantsUnionDiscount * guildCount(player, 'tenantsUnion');
  if (hasPower(s, seat, 'ishel') && player.settlesThisFlood === 0) cost -= r.ishelDiscount;
  return Math.max(0, cost);
}

export function commissionCost(s: PublicState, card: GuildId): number {
  return GUILD[card].cost(s.rules);
}

export function permanentGuildCards(player: Player): number {
  return player.guild.length;
}

// ---------------------------------------------------------------- The river

export function windOf(s: PublicState): Side {
  return OMENS[must(s.omen, 'omen')].wind;
}

export function oldBedStrength(s: PublicState): number {
  const kind = s.omen ? OMENS[s.omen].kind : null;
  if (kind === 'dryBed') return s.rules.dryBedStrength;
  if (kind === 'deepBed') return s.rules.deepBedStrength;
  return s.rules.oldBedStrength;
}

/**
 * The way the river went from here last flood, or null if it did not stand here.
 * `above` is the river's position one tier up. The Head is always position 0.
 */
export function oldBedSide(s: PublicState, tier: number, above: number): Side | null {
  if (!s.oldBed) return null;
  const stoodAt = tier === 1 ? 0 : s.oldBed[tier - 2];
  if (stoodAt !== above) return null;
  return s.oldBed[tier - 1] === step(above, 'W') ? 'W' : 'E';
}

export function leveeStrength(s: PublicState, owner: Seat): number {
  return hasPower(s, owner, 'varrun') ? s.rules.varrunLeveeStrength : s.rules.leveeStrength;
}

export interface StandingPull {
  westDistrict: DistrictId;
  eastDistrict: DistrictId;
  oldBedSide: Side | null;
  west: PushPart[];
  east: PushPart[];
}

/** What pushes the river at a junction before any card: the old bed, then levees. */
export function standingPull(s: PublicState, tier: number, above: number): StandingPull {
  const westDistrict = districtAt(tier, step(above, 'W'));
  const eastDistrict = districtAt(tier, step(above, 'E'));
  const bed = oldBedSide(s, tier, above);
  const west: PushPart[] = [];
  const east: PushPart[] = [];
  if (bed) (bed === 'W' ? west : east).push({ kind: 'oldBed', strength: oldBedStrength(s) });
  const westLevee = districtOf(s, westDistrict).levee;
  if (westLevee !== null) {
    east.push({ kind: 'levee', seat: westLevee, district: westDistrict, strength: leveeStrength(s, westLevee) });
  }
  const eastLevee = districtOf(s, eastDistrict).levee;
  if (eastLevee !== null) {
    west.push({ kind: 'levee', seat: eastLevee, district: eastDistrict, strength: leveeStrength(s, eastLevee) });
  }
  return { westDistrict, eastDistrict, oldBedSide: bed, west, east };
}

export function partStrength(part: PushPart): number {
  return part.kind === 'card' ? part.strength + part.sluice : part.strength;
}

export function totalStrength(parts: PushPart[]): number {
  let total = 0;
  for (const part of parts) total += partStrength(part);
  return total;
}

/** Which way the river turns: the stronger side, or in a tie the old bed, or failing that the wind. */
export function decideTier(west: number, east: number, bed: Side | null, wind: Side): Pick<TierReveal, 'side' | 'decidedBy'> {
  if (west !== east) return { side: west > east ? 'W' : 'E', decidedBy: 'strength' };
  if (bed) return { side: bed, decidedBy: 'oldBed' };
  return { side: wind, decidedBy: 'wind' };
}

/** A committed card as it pushes, with the Sluice marker if it is there. */
export function cardPart(s: PublicState, seat: Seat, commit: Commit, tier: number): PushPart | null {
  const card = commit.cards[tier - 1];
  if (!card) return null;
  return { kind: 'card', seat, strength: card.strength, sluice: commit.sluice === tier ? s.rules.keshSluice : 0 };
}

// ---------------------------------------------------------------- Harvest values

/** Grain one piece earns when the river runs beside its district. */
export function besideGrain(s: PublicState, district: DistrictId): number {
  return s.rules.besideGrain + districtOf(s, district).silt;
}

export function siltAdded(s: PublicState, tier: number): number {
  const base = s.rules.siltByTier[tier - 1] ?? 0;
  const heavy = s.omen !== null && OMENS[s.omen].kind === 'heavyWater';
  return heavy ? base * s.rules.heavyWaterFactor : base;
}

/** Points one stilthouse scores when the river runs through its district. */
export function stilthouseFlood(s: PublicState, seat: Seat, district: DistrictId) {
  const silt = districtOf(s, district).silt;
  const highStilts = s.omen !== null && OMENS[s.omen].kind === 'highStilts' ? s.rules.highStiltsPoints : 0;
  const drumTowers = guildCount(playerAt(s, seat), 'drumTower') * s.rules.drumTowerPoints;
  return { silt, highStilts, drumTowers, points: s.rules.stilthousePoints + silt + highStilts + drumTowers };
}

export function lostSteadingPoints(s: PublicState, seat: Seat): number {
  return hasPower(s, seat, 'suvan') ? s.rules.suvanLostSteadingPoints : s.rules.lostSteadingPoints;
}

/** Points a levee's builder scores when it takes a flood. */
export function leveeFloodPoints(s: PublicState, builder: Seat): number {
  return hasPower(s, builder, 'varrun') ? forTable(s.rules, s.players.length).varrunLeveePoints : 0;
}

/** Current cards drawn at the start of each flood. */
export function floodDraw(s: PublicState, seat: Seat): number {
  const extra = hasPower(s, seat, 'yalde') ? s.rules.yaldeCards : 0;
  return s.rules.drawPerFlood + extra + guildCount(playerAt(s, seat), 'scribesSeat') * s.rules.scribesSeatCards;
}
