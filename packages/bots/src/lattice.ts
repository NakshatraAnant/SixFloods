import { DISTRICT_COUNT, districtAt, prophecy, neighbours, TIER_COUNT, tierOf } from '@game/data';
import {
  besideGrain,
  leveeFloodPoints,
  lostSteadingPoints,
  siltAdded,
  standingPull,
  stilthouseFlood,
  totalStrength,
  type PlayerView,
  type Seat,
} from '@game/engine';

/**
 * The delta as a lattice. A junction is a place where the river chooses: it stands at position `above`
 * in the tier over `tier`. There are 15, counted from the Head down and west to east.
 */
export const JUNCTION_COUNT = (TIER_COUNT * (TIER_COUNT + 1)) / 2;
export const junctionAt = (tier: number, above: number): number => (tier * (tier - 1)) / 2 + above;

const NEIGHBOURS = Array.from({ length: DISTRICT_COUNT }, (_, d) => neighbours(d));
export const neighboursOf = (district: number): readonly number[] => NEIGHBOURS[district] as readonly number[];

/** Reads a number from a list that is known to be long enough. */
export const at = (list: ArrayLike<number>, index: number): number => list[index] as number;

export interface Forecast {
  /** Old bed and levee push at each junction, positive to the east. */
  standing: number[];
  /** Chance that the river goes east at each junction. */
  east: number[];
  /** Chance that the river comes to each junction. */
  reach: number[];
  /** Chance that each district is flooded, and that it lies beside the river. */
  flooded: number[];
  beside: number[];
  /** How far cards usually swing a junction. A bigger table swings further. */
  swing: number;
}

export function chanceEast(push: number, swing: number): number {
  return 1 / (1 + Math.exp(-push / swing));
}

export function swingFor(playerCount: number): number {
  return Math.sqrt(playerCount);
}

export function standingPushes(view: PlayerView): number[] {
  const pushes: number[] = [];
  for (let tier = 1; tier <= TIER_COUNT; tier++) {
    for (let above = 0; above < tier; above++) {
      const pull = standingPull(view, tier, above);
      pushes.push(totalStrength(pull.east) - totalStrength(pull.west));
    }
  }
  return pushes;
}

/** Follows the river down from chances at each junction. Tiers already resolved are certain. */
export function forecastFrom(standing: number[], cardPush: readonly number[], swing: number, course: readonly number[] = []): Forecast {
  const east: number[] = [];
  const reach = new Array<number>(JUNCTION_COUNT).fill(0);
  const flooded = new Array<number>(DISTRICT_COUNT).fill(0);
  const beside = new Array<number>(DISTRICT_COUNT).fill(0);
  reach[0] = 1;
  for (let tier = 1; tier <= TIER_COUNT; tier++) {
    const known = course[tier - 1];
    for (let above = 0; above < tier; above++) {
      const j = junctionAt(tier, above);
      const chance = known === undefined ? chanceEast(at(standing, j) + at(cardPush, tier - 1), swing) : known === above + 1 ? 1 : 0;
      east.push(chance);
      const here = at(reach, j);
      const west = districtAt(tier, above);
      flooded[west] = at(flooded, west) + here * (1 - chance);
      flooded[west + 1] = at(flooded, west + 1) + here * chance;
      if (tier === TIER_COUNT) continue;
      const below = junctionAt(tier + 1, above);
      reach[below] = at(reach, below) + here * (1 - chance);
      reach[below + 1] = at(reach, below + 1) + here * chance;
    }
  }
  for (let d = 0; d < DISTRICT_COUNT; d++) for (const next of neighboursOf(d)) beside[next] = at(beside, next) + at(flooded, d);
  return { standing, east, reach, flooded, beside, swing };
}

/** How a player weighs the two things a flood does to pieces. 1 is even-handed. */
export interface Weights {
  stilts: number;
  safety: number;
}

/**
 * What each seat's points and grain would be worth to it if the river ran through each district this flood.
 * One list of districts for each seat. Works through the pieces once, because bots ask this constantly.
 */
export function floodGains(view: PlayerView, grainWorths: readonly number[], weights: Weights = { stilts: 1, safety: 1 }): number[][] {
  const r = view.rules;
  const last = view.flood >= view.config.floods;
  const gains = view.players.map(() => new Array<number>(DISTRICT_COUNT).fill(0));
  view.board.forEach((place, d) => {
    const added = Math.min(r.maxSilt, place.silt + siltAdded(view, tierOf(d))) - place.silt;
    for (const { owner, kind } of place.pieces) {
      const mine = gains[owner] as number[];
      const grain = at(grainWorths, owner);
      if (kind === 'stilthouse') {
        mine[d] = at(mine, d) + weights.stilts * stilthouseFlood(view, owner, d).points + added * r.endPointsPerSiltStilthouse;
      } else if (place.levee === null) {
        // What it would take to put the steading back, or the silt it stands on if there is no time left.
        const worth = last ? place.silt * r.endPointsPerSiltSteading : (r.settleBaseCost + place.silt) * grain + 1;
        mine[d] = at(mine, d) + lostSteadingPoints(view, owner) - weights.safety * worth;
      } else {
        mine[d] = at(mine, d) + added * r.endPointsPerSiltSteading;
      }
      const beside = besideGrain(view, d) * grain;
      for (const next of neighboursOf(d)) mine[next] = at(mine, next) + beside;
    }
    if (place.levee !== null) {
      const builder = gains[place.levee] as number[];
      builder[d] = at(builder, d) + leveeFloodPoints(view, place.levee) - (last ? 0 : 0.5);
    }
  });
  return gains;
}

/** Adds a seat's own prophecies to the mouths, more strongly as the final flood comes near. */
export function addProphecies(view: PlayerView, values: number[]): number[] {
  if (!view.own) return values;
  const floodsLeft = view.config.floods - view.flood;
  const weight = [1, 0.3, 0.15, 0.05][floodsLeft] ?? 0;
  if (weight === 0) return values;
  for (const id of view.own.prophecies) {
    const card = prophecy(id);
    for (const mouth of card.mouths) {
      const d = districtAt(TIER_COUNT, mouth);
      values[d] = at(values, d) + weight * card.points(view.rules);
    }
  }
  return values;
}

/** Values a course by looking down the lattice: each district plus what is likely to follow below it. */
export function lookDown(values: readonly number[], forecast: Forecast): number[] {
  const total = [...values];
  for (let tier = TIER_COUNT - 1; tier >= 1; tier--) {
    for (let position = 0; position <= tier; position++) {
      const d = districtAt(tier, position);
      const chance = at(forecast.east, junctionAt(tier + 1, position));
      const below = districtAt(tier + 1, position);
      total[d] = at(total, d) + (1 - chance) * at(total, below) + chance * at(total, below + 1);
    }
  }
  return total;
}

/** How much a seat would rather the river went east than west in a tier, wherever it may stand. */
export function eastPreference(total: readonly number[], forecast: Forecast, tier: number): number {
  let preference = 0;
  for (let above = 0; above < tier; above++) {
    const west = districtAt(tier, above);
    preference += at(forecast.reach, junctionAt(tier, above)) * (at(total, west + 1) - at(total, west));
  }
  return preference;
}

/** The expected gain from one more push of `strength` east (or west, if negative) in a tier. */
export function pushGain(
  total: readonly number[],
  forecast: Forecast,
  cardPush: readonly number[],
  tier: number,
  strength: number,
): number {
  let gain = 0;
  for (let above = 0; above < tier; above++) {
    const j = junctionAt(tier, above);
    const west = districtAt(tier, above);
    const before = at(forecast.standing, j) + at(cardPush, tier - 1);
    const shift = chanceEast(before + strength, forecast.swing) - chanceEast(before, forecast.swing);
    gain += at(forecast.reach, j) * shift * (at(total, west + 1) - at(total, west));
  }
  return gain;
}

/** The push expected of a rival who cares a great deal about a tier. Measured from bots' own games. */
const RIVAL_PUSH = 1.15;

/**
 * Which way everyone but one seat is likely to push, given what each seat wants from the river.
 *
 * What a player wants in one tier depends on where they expect the river to go in the others,
 * so the guess is made twice, the second time knowing the first.
 */
export function crowdPush(view: PlayerView, wants: readonly number[][], except: Seat, standing: number[], swing: number): number[] {
  let push = [0, 0, 0, 0, 0];
  for (const confidence of [0.6, 1]) {
    const forecast = forecastFrom(standing, push, swing, view.course);
    const next = [0, 0, 0, 0, 0];
    wants.forEach((values, seat) => {
      if (seat === except) return;
      const total = lookDown(values, forecast);
      for (let tier = view.course.length + 1; tier <= TIER_COUNT; tier++) {
        next[tier - 1] = at(next, tier - 1) + confidence * RIVAL_PUSH * Math.tanh(eastPreference(total, forecast, tier) / 2);
      }
    });
    push = next;
  }
  for (const pledge of view.pledges) {
    if (pledge.status !== 'open' || pledge.from === except) continue;
    push[pledge.tier - 1] = at(push, pledge.tier - 1) + (pledge.side === 'E' ? 1 : -1);
  }
  return push;
}
