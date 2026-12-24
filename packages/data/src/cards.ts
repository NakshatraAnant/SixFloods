import { DISTRICT_NAMES, SIDE_NAMES, TIER_COUNT, type Side } from './board.ts';
import type { Rules } from './rules.ts';
import { count } from './words.ts';

// ---------------------------------------------------------------- Omens

export const OMEN_KINDS = ['dryBed', 'deepBed', 'heavyWater', 'earlyRains', 'highStilts', 'wind'] as const;
export type OmenKind = (typeof OMEN_KINDS)[number];

export interface Omen {
  id: OmenId;
  kind: OmenKind;
  wind: Side;
  name: string;
  copies: number;
  text: (rules: Rules) => string;
}

export type OmenId = `${OmenKind}-${Side}`;

const OMEN_TEXT: Record<OmenKind, { name: (wind: Side) => string; copies: number; text: (rules: Rules, wind: Side) => string }> = {
  dryBed: {
    name: () => 'Dry Bed',
    copies: 1,
    text: (r) => `The old bed pushes with strength ${r.dryBedStrength} this flood. It still breaks ties.`,
  },
  deepBed: {
    name: () => 'Deep Bed',
    copies: 1,
    text: (r) => `The old bed pushes with strength ${r.deepBedStrength} this flood.`,
  },
  heavyWater: {
    name: () => 'Heavy Water',
    copies: 1,
    text: (r) =>
      r.heavyWaterFactor === 2
        ? 'The river leaves twice as much silt this flood.'
        : `The river leaves ${r.heavyWaterFactor} times as much silt this flood.`,
  },
  earlyRains: {
    name: () => 'Early Rains',
    copies: 1,
    text: (r) => `Every player takes ${r.earlyRainsGrain} more grain now.`,
  },
  highStilts: {
    name: () => 'High Stilts',
    copies: 1,
    text: (r) => `Each flooded stilthouse scores ${r.highStiltsPoints} more this flood.`,
  },
  wind: {
    name: (wind) => (wind === 'W' ? 'West Wind' : 'East Wind'),
    copies: 4,
    text: (_r, wind) => `Ties go ${SIDE_NAMES[wind]}, unless the old bed settles them.`,
  },
};

export const OMENS: Record<OmenId, Omen> = Object.fromEntries(
  OMEN_KINDS.flatMap((kind) =>
    (['W', 'E'] as const).map((wind) => {
      const id: OmenId = `${kind}-${wind}`;
      const base = OMEN_TEXT[kind];
      const omen: Omen = { id, kind, wind, name: base.name(wind), copies: base.copies, text: (rules) => base.text(rules, wind) };
      return [id, omen];
    }),
  ),
) as Record<OmenId, Omen>;

export const OMEN_LIST: Omen[] = Object.values(OMENS);

/** The 18 omen cards, in printing order. */
export const OMEN_CARDS: OmenId[] = OMEN_LIST.flatMap((omen) => Array<OmenId>(omen.copies).fill(omen.id));

export function mirrorOmen(id: OmenId): OmenId {
  const omen = OMENS[id];
  return `${omen.kind}-${omen.wind === 'W' ? 'E' : 'W'}`;
}

// ---------------------------------------------------------------- Prophecies

export type ProphecyId = `mouth-${number}` | 'coast-west' | 'coast-middle' | 'coast-east';

export interface Prophecy {
  id: ProphecyId;
  name: string;
  /** Mouth positions, 0 in the west to 5 in the east, that fulfil it. */
  mouths: number[];
  points: (rules: Rules) => number;
  text: (rules: Rules) => string;
}

const MOUTHS = DISTRICT_NAMES[TIER_COUNT - 1] ?? [];

const mouthProphecies: Prophecy[] = MOUTHS.map((name, position) => ({
  id: `mouth-${position}` as const,
  name,
  mouths: [position],
  points: (r: Rules) => r.prophecyMouthPoints,
  text: (r: Rules) => `Score ${r.prophecyMouthPoints} if the river ends the final flood at ${name}.`,
}));

const coast = (id: ProphecyId, name: string, mouths: [number, number]): Prophecy => ({
  id,
  name,
  mouths,
  points: (r) => r.prophecyCoastPoints,
  text: (r) => `Score ${r.prophecyCoastPoints} if the river ends the final flood at ${MOUTHS[mouths[0]]} or ${MOUTHS[mouths[1]]}.`,
});

export const PROPHECY_LIST: Prophecy[] = [
  ...mouthProphecies,
  coast('coast-west', 'Western Coast', [0, 1]),
  coast('coast-middle', 'Middle Coast', [2, 3]),
  coast('coast-east', 'Eastern Coast', [4, 5]),
];

export const PROPHECIES: Record<string, Prophecy> = Object.fromEntries(PROPHECY_LIST.map((p) => [p.id, p]));

export function prophecy(id: ProphecyId): Prophecy {
  const found = PROPHECIES[id];
  if (!found) throw new Error(`There is no prophecy called ${id}.`);
  return found;
}

/** The 27 prophecy cards. */
export function prophecyCards(rules: Rules): ProphecyId[] {
  return PROPHECY_LIST.flatMap((p) => Array<ProphecyId>(rules.prophecyCopies).fill(p.id));
}

export function mirrorProphecy(id: ProphecyId): ProphecyId {
  if (id === 'coast-west') return 'coast-east';
  if (id === 'coast-east') return 'coast-west';
  if (id === 'coast-middle') return id;
  return `mouth-${MOUTHS.length - 1 - Number(id.slice('mouth-'.length))}`;
}

// ---------------------------------------------------------------- Guild cards

export const GUILD_IDS = [
  'granaryLease',
  'drumTower',
  'scribesSeat',
  'springTide',
  'tenantsUnion',
  'fanCharter',
  'causeway',
  'siltRights',
] as const;
export type GuildId = (typeof GUILD_IDS)[number];

export interface GuildCard {
  id: GuildId;
  name: string;
  /** When it matters: every flood, once now, or at the end. */
  when: 'Every flood' | 'At once' | 'At the end';
  /** Spring Tide leaves the table when bought, so it does not use one of the player's places. */
  permanent: boolean;
  cost: (rules: Rules) => number;
  text: (rules: Rules) => string;
}

const cost = (id: GuildId) => (rules: Rules) => rules.guildCost[id];

export const GUILD: Record<GuildId, GuildCard> = {
  granaryLease: {
    id: 'granaryLease',
    name: 'Granary Lease',
    when: 'Every flood',
    permanent: true,
    cost: cost('granaryLease'),
    text: (r) => `Each Harvest, if you have a piece beside the river, take ${r.granaryLeaseGrain} grain.`,
  },
  drumTower: {
    id: 'drumTower',
    name: 'Drum Tower',
    when: 'Every flood',
    permanent: true,
    cost: cost('drumTower'),
    text: (r) => `Each of your flooded stilthouses scores ${r.drumTowerPoints} more.`,
  },
  scribesSeat: {
    id: 'scribesSeat',
    name: "Scribe's Seat",
    when: 'Every flood',
    permanent: true,
    cost: cost('scribesSeat'),
    text: (r) => `Draw ${count(r.scribesSeatCards, 'extra card')} each flood.`,
  },
  springTide: {
    id: 'springTide',
    name: 'Spring Tide',
    when: 'At once',
    permanent: false,
    cost: cost('springTide'),
    text: (r) =>
      `Add a strength ${r.springTideStrength} Current card to your hand permanently. Not counted in the limit of ${r.guildLimit}.`,
  },
  tenantsUnion: {
    id: 'tenantsUnion',
    name: "Tenants' Union",
    when: 'Every flood',
    permanent: true,
    cost: cost('tenantsUnion'),
    text: (r) => `Your Settles cost ${r.tenantsUnionDiscount} less, to a minimum of 0.`,
  },
  fanCharter: {
    id: 'fanCharter',
    name: 'Fan Charter',
    when: 'At the end',
    permanent: true,
    cost: cost('fanCharter'),
    text: (r) => `Score ${count(r.fanCharterPoints, 'point')} for each of your pieces in tiers IV and V.`,
  },
  causeway: {
    id: 'causeway',
    name: 'Causeway',
    when: 'At the end',
    permanent: true,
    cost: cost('causeway'),
    text: (r) => `Score ${count(r.causewayPoints, 'point')} for each tier where you have a piece.`,
  },
  siltRights: {
    id: 'siltRights',
    name: 'Silt Rights',
    when: 'Every flood',
    permanent: true,
    cost: cost('siltRights'),
    text: (r) => `Each Harvest, take ${r.siltRightsGrain} grain for each of your districts beside the river that has silt.`,
  },
};

/** Tiers counted by Fan Charter. */
export const FAN_TIERS = [4, 5];

export const GUILD_LIST: GuildCard[] = GUILD_IDS.map((id) => GUILD[id]);

/** The 32 guild cards. */
export function guildCards(rules: Rules): GuildId[] {
  return GUILD_IDS.flatMap((id) => Array<GuildId>(rules.guildCopies).fill(id));
}
