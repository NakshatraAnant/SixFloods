import { SIDE_NAMES, TIER_NUMERALS, type Side } from './board.ts';

/** Where points come from, in the order they are shown. */
export const SCORE_SOURCES = [
  'stilthouses',
  'lostSteadings',
  'levees',
  'tithes',
  'siltSteadings',
  'siltStilthouses',
  'prophecies',
  'guild',
  'seals',
  'grain',
] as const;
export type ScoreSource = (typeof SCORE_SOURCES)[number];

export const SCORE_SOURCE_NAMES: Record<ScoreSource, string> = {
  stilthouses: 'Flooded stilthouses',
  lostSteadings: 'Steadings lost to floods',
  levees: 'Varrun levees',
  tithes: 'Tithes',
  siltSteadings: 'Silt under steadings',
  siltStilthouses: 'Silt under stilthouses',
  prophecies: 'Prophecies',
  guild: 'Guild cards',
  seals: 'Rival seals',
  grain: 'Grain left over',
};

export function tierName(tier: number): string {
  return `tier ${TIER_NUMERALS[tier - 1]}`;
}

export function sideName(side: Side): string {
  return SIDE_NAMES[side];
}
