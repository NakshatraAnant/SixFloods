import { DISTRICT_COUNT } from './board.ts';
import { guildCards, OMEN_CARDS, prophecyCards } from './cards.ts';
import { HOUSE_IDS } from './houses.ts';
import type { Rules } from './rules.ts';

/** How many of each card a full set holds. The print checks count the real PDF against this. */
export function cardCounts(rules: Rules) {
  return {
    current: HOUSE_IDS.length * rules.currentDeck.length,
    springTide: rules.guildCopies,
    guild: guildCards(rules).length,
    omen: OMEN_CARDS.length,
    prophecy: prophecyCards(rules).length,
    reference: rules.maxPlayers,
  };
}
export type CardDeck = keyof ReturnType<typeof cardCounts>;

/** How many tokens the print kit makes. The rules set no limit on grain or levees: these are what a table is likely to need. */
export function tokenCounts(rules: Rules) {
  return {
    silt: DISTRICT_COUNT * rules.maxSilt,
    levees: DISTRICT_COUNT,
    varrunLevees: 12,
    grainOnes: 104,
    grainFives: 40,
    river: 5,
    oldBed: 5,
  };
}

/** The value of the larger grain token. A convenience at the table, not a rule. */
export const LARGE_GRAIN_TOKEN = 5;

/** Spaces on the score track around the board, from 0. */
export const SCORE_TRACK = 100;
