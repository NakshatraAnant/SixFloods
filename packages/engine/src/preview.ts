import { districtAt, neighbours, type DistrictId, step, TIER_COUNT, tierOf, positionOf } from '@game/data';
import {
  besideGrain,
  districtOf,
  leveeFloodPoints,
  lostSteadingPoints,
  must,
  pieceIn,
  settleCost,
  slotLimit,
  standingPull,
  stilthouseFlood,
  totalStrength,
} from './helpers.ts';
import type { PieceKind, PlayerView, PublicState, Seat, TierReveal } from './types.ts';

export interface DistrictPreview {
  district: DistrictId;
  silt: number;
  levee: Seat | null;
  occupants: { seat: Seat; kind: PieceKind }[];
  slots: number;
  settleCost: number;
  /** Grain per piece if the river runs beside it. */
  besideGrain: number;
  /** What the flood would do to a steading and a stilthouse of this seat, there now or built there. */
  steadingSafe: boolean;
  steadingPoints: number;
  stilthousePoints: number;
  /** Points for the levee's builder if the river comes here. */
  leveePoints: number;
}

/** Everything the screen shows when a player selects a district, worked out by the real rules. */
export function previewDistrict(s: PublicState, seat: Seat, district: DistrictId): DistrictPreview {
  const place = districtOf(s, district);
  return {
    district,
    silt: place.silt,
    levee: place.levee,
    occupants: place.pieces.map((piece) => ({ seat: piece.owner, kind: piece.kind })),
    slots: slotLimit(s),
    settleCost: settleCost(s, seat, district),
    besideGrain: besideGrain(s, district),
    steadingSafe: place.levee !== null,
    steadingPoints: place.levee !== null ? 0 : lostSteadingPoints(s, seat),
    stilthousePoints: stilthouseFlood(s, seat, district).points,
    leveePoints: place.levee === null ? 0 : leveeFloodPoints(s, place.levee),
  };
}

export interface JunctionPull {
  /** Position in the tier above. */
  above: number;
  west: number;
  east: number;
  /** Positive pushes east, negative pushes west. */
  net: number;
  oldBed: 'W' | 'E' | null;
  westDistrict: DistrictId;
  eastDistrict: DistrictId;
}

/** Old bed and levee pull at every place the river could stand above a tier. */
export function tierPulls(s: PublicState, tier: number): JunctionPull[] {
  const pulls: JunctionPull[] = [];
  const places = tier === 1 ? 1 : tier;
  for (let above = 0; above < places; above++) {
    const pull = standingPull(s, tier, above);
    const west = totalStrength(pull.west);
    const east = totalStrength(pull.east);
    pulls.push({
      above,
      west,
      east,
      net: east - west,
      oldBed: pull.oldBedSide,
      westDistrict: pull.westDistrict,
      eastDistrict: pull.eastDistrict,
    });
  }
  return pulls;
}

/** For the "Why did the river go there?" button. */
export function revealFor(s: PublicState, tier: number): TierReveal | null {
  return s.reveals.find((reveal) => reveal.tier === tier) ?? null;
}

/** Grain and points one seat would get from a finished course, before silt is added. */
export function courseValue(s: PublicState, seat: Seat, course: number[]): { grain: number; points: number; lost: number } {
  let grain = 0;
  let points = 0;
  let lost = 0;
  for (let i = 0; i < TIER_COUNT; i++) {
    const flooded = districtAt(i + 1, must(course[i], 'position'));
    const place = districtOf(s, flooded);
    const mine = pieceIn(place, seat);
    if (mine?.kind === 'stilthouse') points += stilthouseFlood(s, seat, flooded).points;
    if (mine?.kind === 'steading' && place.levee === null) {
      points += lostSteadingPoints(s, seat);
      lost++;
    }
    if (place.levee === seat) points += leveeFloodPoints(s, seat);
    for (const next of neighbours(flooded)) if (pieceIn(districtOf(s, next), seat)) grain += besideGrain(s, next);
  }
  return { grain, points, lost };
}

/** The two districts the river can reach from here in the tier below. */
export function nextDistricts(district: DistrictId): [DistrictId, DistrictId] | null {
  const tier = tierOf(district);
  if (tier >= TIER_COUNT) return null;
  const position = positionOf(district);
  return [districtAt(tier + 1, step(position, 'W')), districtAt(tier + 1, step(position, 'E'))];
}

export type { PlayerView };
