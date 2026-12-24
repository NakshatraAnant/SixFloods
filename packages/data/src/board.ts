/** Tiers are numbered 1 to 5 from the Head down. Positions run from 0 in the west. */
export const TIER_COUNT = 5;

export const HEAD_NAME = 'The Head';

export const TIER_NUMERALS = ['I', 'II', 'III', 'IV', 'V'] as const;

export const DISTRICT_NAMES: readonly (readonly string[])[] = [
  ['Upper Weir', 'Bellwether'],
  ['Hollow Kiln', 'Tern Market', 'Sedge Gate'],
  ['Old Ropewalk', 'Lantern Bar', 'Marl Cross', 'Heron Stair'],
  ['Salt Row', 'Netmakers', 'The Shallows', 'Clay Pits', 'Long Reed'],
  ['Gull Mouth', 'Broken Quay', 'Amber Mouth', 'Drum Mouth', 'Eel Mouth', 'Last Light'],
];

export const DISTRICT_COUNT = DISTRICT_NAMES.reduce((sum, tier) => sum + tier.length, 0);

/** A district is a whole number, 0 to 19, counted from the Head down and west to east. */
export type DistrictId = number;

export type Side = 'W' | 'E';

export const SIDE_NAMES: Record<Side, string> = { W: 'west', E: 'east' };

export function opposite(side: Side): Side {
  return side === 'W' ? 'E' : 'W';
}

/** How many districts a tier has. */
export function tierWidth(tier: number): number {
  return tier + 1;
}

export function districtAt(tier: number, position: number): DistrictId {
  return (tier * (tier + 1)) / 2 - 1 + position;
}

const TIER_OF: number[] = [];
const POSITION_OF: number[] = [];
for (let tier = 1; tier <= TIER_COUNT; tier++) {
  for (let position = 0; position < tierWidth(tier); position++) {
    TIER_OF.push(tier);
    POSITION_OF.push(position);
  }
}

export function tierOf(district: DistrictId): number {
  return TIER_OF[district] ?? 0;
}

export function positionOf(district: DistrictId): number {
  return POSITION_OF[district] ?? 0;
}

export function districtName(district: DistrictId): string {
  return DISTRICT_NAMES[tierOf(district) - 1]?.[positionOf(district)] ?? '';
}

export function findDistrict(name: string): DistrictId {
  for (let d = 0; d < DISTRICT_COUNT; d++) if (districtName(d) === name) return d;
  throw new Error(`There is no district called ${name}.`);
}

/** The districts immediately west and east of one, in the same tier. */
export function neighbours(district: DistrictId): DistrictId[] {
  const tier = tierOf(district);
  const position = positionOf(district);
  const result: DistrictId[] = [];
  if (position > 0) result.push(district - 1);
  if (position < tierWidth(tier) - 1) result.push(district + 1);
  return result;
}

/** Where the river goes from a position in the tier above, or from the Head (position 0). */
export function step(position: number, side: Side): number {
  return side === 'W' ? position : position + 1;
}

/** The same district seen in a mirror. Used to test that west and east are treated alike. */
export function mirrorDistrict(district: DistrictId): DistrictId {
  const tier = tierOf(district);
  return districtAt(tier, tierWidth(tier) - 1 - positionOf(district));
}
