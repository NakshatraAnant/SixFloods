import type { GuildId } from './cards.ts';
import type { HouseId } from './houses.ts';

/**
 * Every number in the rules. Nothing else in the project may hold one of these values:
 * the engine, bots, cards, rulebook, tutorial and print kit all read them from here.
 */
export interface Rules {
  /** Shown on every printed sheet and saved with every recorded game. */
  version: string;

  // Table size
  minPlayers: number;
  maxPlayers: number;
  /** From this many players the larger-table settings apply. */
  largeTableFrom: number;

  // Length
  floods: number;
  firstFloodFloods: number;

  // What each player has
  steadingSupply: number;
  stilthouseSupply: number;
  sealSupply: number;
  currentDeck: number[];
  startingGrain: Record<HouseId, number>;
  /** Starting grain for everyone when House powers are switched off. */
  startingGrainWithoutPowers: number;
  startingHand: number;
  openingSteadings: number;

  // Board
  slots: number;
  slotsLargeTable: number;
  maxSilt: number;

  // Omen
  incomeGrain: number;
  earlyRainsGrain: number;
  reliefFromFlood: number;
  /** Relief goes to a player with at least ceil(playerCount * reliefShare) players strictly ahead. */
  reliefShare: number;
  reliefGrain: number;
  drawPerFlood: number;

  // Works
  worksRounds: number;
  shortWorksRounds: number;
  settleBaseCost: number;
  raiseCost: number;
  embankCost: number;
  titheCost: number;
  tithePoints: number;
  tithesPerFlood: number;
  gatherGrain: number;
  gatherCards: number;

  // Guild
  guildRow: number;
  guildLimit: number;
  guildCopies: number;
  guildCost: Record<GuildId, number>;
  /** 'deck' plays the 32 real cards. 'random' refills with any card, as the C reference did. */
  guildRefill: 'deck' | 'random';
  granaryLeaseGrain: number;
  drumTowerPoints: number;
  scribesSeatCards: number;
  springTideStrength: number;
  tenantsUnionDiscount: number;
  fanCharterPoints: number;
  causewayPoints: number;
  siltRightsGrain: number;

  // Parley
  parleySeconds: number;
  sealPoints: number;

  // River
  oldBedStrength: number;
  dryBedStrength: number;
  deepBedStrength: number;
  leveeStrength: number;

  // Harvest
  besideGrain: number;
  stilthousePoints: number;
  highStiltsPoints: number;
  lostSteadingPoints: number;
  /** Silt added to the flooded district, by tier I to V. */
  siltByTier: number[];
  heavyWaterFactor: number;
  handLimit: number;

  // Houses
  varrunLeveeStrength: number;
  varrunLeveePoints: number;
  varrunLeveePointsLargeTable: number;
  varrunFreeLevees: number;
  ishelDiscount: number;
  ombrelGrain: number;
  tiskaSlides: number;
  tiskaSlidesLargeTable: number;
  keshSluice: number;
  suvanLostSteadingPoints: number;
  yaldeCards: number;
  /** Yalde may turn a card once this tier has resolved. */
  yaldeTurnsAfterTier: number;

  // Prophecies
  propheciesDealt: number;
  marounProphecies: number;
  prophecyCopies: number;
  prophecyMouthPoints: number;
  prophecyCoastPoints: number;

  // End of the game
  endPointsPerSiltSteading: number;
  endPointsPerSiltStilthouse: number;
  grainPerPoint: number;
}

export const RULES_1_0: Rules = {
  version: '1.0',

  minPlayers: 4,
  maxPlayers: 8,
  largeTableFrom: 7,

  floods: 6,
  firstFloodFloods: 4,

  steadingSupply: 8,
  stilthouseSupply: 5,
  sealSupply: 2,
  currentDeck: [1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 4, 4, 5],
  startingGrain: { varrun: 5, ishel: 3, ombrel: 2, tiska: 4, kesh: 5, maroun: 5, suvan: 5, yalde: 5 },
  startingGrainWithoutPowers: 5,
  startingHand: 3,
  openingSteadings: 2,

  slots: 3,
  slotsLargeTable: 4,
  maxSilt: 3,

  incomeGrain: 1,
  earlyRainsGrain: 1,
  reliefFromFlood: 2,
  reliefShare: 0.5,
  reliefGrain: 2,
  drawPerFlood: 3,

  worksRounds: 2,
  shortWorksRounds: 1,
  settleBaseCost: 1,
  raiseCost: 3,
  embankCost: 2,
  titheCost: 3,
  tithePoints: 2,
  tithesPerFlood: 1,
  gatherGrain: 2,
  gatherCards: 2,

  guildRow: 4,
  guildLimit: 4,
  guildCopies: 4,
  guildCost: {
    granaryLease: 3,
    drumTower: 3,
    scribesSeat: 2,
    springTide: 2,
    tenantsUnion: 2,
    fanCharter: 3,
    causeway: 3,
    siltRights: 3,
  },
  guildRefill: 'deck',
  granaryLeaseGrain: 1,
  drumTowerPoints: 1,
  scribesSeatCards: 1,
  springTideStrength: 4,
  tenantsUnionDiscount: 1,
  fanCharterPoints: 1,
  causewayPoints: 1,
  siltRightsGrain: 1,

  parleySeconds: 180,
  sealPoints: 3,

  oldBedStrength: 2,
  dryBedStrength: 0,
  deepBedStrength: 4,
  leveeStrength: 2,

  besideGrain: 1,
  stilthousePoints: 3,
  highStiltsPoints: 1,
  lostSteadingPoints: 1,
  siltByTier: [1, 1, 1, 2, 2],
  heavyWaterFactor: 2,
  handLimit: 8,

  varrunLeveeStrength: 3,
  varrunLeveePoints: 2,
  varrunLeveePointsLargeTable: 2,
  varrunFreeLevees: 1,
  ishelDiscount: 1,
  ombrelGrain: 1,
  tiskaSlides: 1,
  tiskaSlidesLargeTable: 1,
  keshSluice: 2,
  suvanLostSteadingPoints: 3,
  yaldeCards: 1,
  yaldeTurnsAfterTier: 2,

  propheciesDealt: 2,
  marounProphecies: 3,
  prophecyCopies: 3,
  prophecyMouthPoints: 6,
  prophecyCoastPoints: 4,

  endPointsPerSiltSteading: 1,
  endPointsPerSiltStilthouse: 2,
  grainPerPoint: 4,
};

/**
 * Every version of the rules that a game can be played with. Version 1.0 never changes, so that old results keep their meaning.
 *
 * To try a change, copy the whole block of 1.1-candidate and put the copy below it. Give the copy its own name
 * in all three places, say in the note what is different, and write the numbers that differ.
 * It can then be chosen under "More options" when a game is set up, and with --preset in the simulator.
 */
export const PRESETS = {
  '1.0': {
    label: 'Version 1.0',
    note: 'The first version, before any testing.',
    rules: RULES_1_0,
  },
  '1.1-candidate': {
    label: 'Version 1.1 candidate',
    note: 'An experiment for 7 or 8 players: Varrun scores 1, not 2, when its levee takes a flood, and Tiska may slide two steadings.',
    rules: {
      ...RULES_1_0,
      version: '1.1-candidate',
      varrunLeveePointsLargeTable: 1,
      tiskaSlidesLargeTable: 2,
    },
  },
} satisfies Record<string, { label: string; note: string; rules: Rules }>;

export type PresetId = keyof typeof PRESETS;

/**
 * The usual version. Games follow it unless another one is chosen, and so do the rulebook, the lessons,
 * the pages and everything that is printed. When an experiment has proved itself, put its name here.
 */
export const USUAL_VERSION: PresetId = '1.0';
export const RULES: Rules = PRESETS[USUAL_VERSION].rules;

/** What a version comes down to at a table of this size. Numbers for the other size of table make no difference there. */
function inUse(rules: Rules, playerCount: number): string {
  const elsewhere = { slotsLargeTable: 0, varrunLeveePointsLargeTable: 0, tiskaSlidesLargeTable: 0 };
  return JSON.stringify({ ...rules, ...forTable(rules, playerCount), ...elsewhere, version: '' });
}

/** The versions to choose between at a table of this size: the usual one, and any that plays differently there. */
export function versionsFor(playerCount: number, usual: PresetId = USUAL_VERSION): PresetId[] {
  const usually = inUse(PRESETS[usual].rules, playerCount);
  return (Object.keys(PRESETS) as PresetId[]).filter((id) => id === usual || inUse(PRESETS[id].rules, playerCount) !== usually);
}

/** The version that is played. A choice that changes nothing at this size, or no longer exists, gives way to the usual one. */
export function versionAt(chosen: PresetId, playerCount: number, usual: PresetId = USUAL_VERSION): PresetId {
  return versionsFor(playerCount, usual).includes(chosen) ? chosen : usual;
}

/** The three values that depend on how many people are playing. */
export function forTable(rules: Rules, playerCount: number) {
  const large = playerCount >= rules.largeTableFrom;
  return {
    large,
    slots: large ? rules.slotsLargeTable : rules.slots,
    varrunLeveePoints: large ? rules.varrunLeveePointsLargeTable : rules.varrunLeveePoints,
    tiskaSlides: large ? rules.tiskaSlidesLargeTable : rules.tiskaSlides,
  };
}

/** How many players must be strictly ahead before relief is paid. */
export function reliefThreshold(rules: Rules, playerCount: number): number {
  return Math.ceil(playerCount * rules.reliefShare);
}
