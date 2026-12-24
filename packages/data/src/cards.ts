import { DISTRICT_NAMES, SIDE_NAMES, type Side, TIER_COUNT } from './board.ts';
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
  /** A line drawing in the same 40 by 40 box as the House marks. */
  mark: string;
}

const cost = (id: GuildId) => (rules: Rules) => rules.guildCost[id];

export const GUILD: Record<GuildId, GuildCard> = {
  granaryLease: {
    id: 'granaryLease',
    mark: 'M8,33V17L20,7L32,17V33ZM8,24H32M20,33V24M14,17.5H26',
    name: 'Granary Lease',
    when: 'Every flood',
    permanent: true,
    cost: cost('granaryLease'),
    text: (r) => `Each Harvest, if you have a piece beside the river, take ${r.granaryLeaseGrain} grain.`,
  },
  drumTower: {
    id: 'drumTower',
    mark: 'M13,35L15.5,20M27,35L24.5,20M14,28H26M10,11a10,3.4 0 0 1 20,0v6a10,3.4 0 0 1 -20,0ZM10,11a10,3.4 0 0 0 20,0M6,4L15,10M34,4L25,10',
    name: 'Drum Tower',
    when: 'Every flood',
    permanent: true,
    cost: cost('drumTower'),
    text: (r) => `Each of your flooded stilthouses scores ${r.drumTowerPoints} more.`,
  },
  scribesSeat: {
    id: 'scribesSeat',
    mark: 'M8,11H24V32H11.5a3.5,3.5 0 0 1 -3.5,-3.5ZM12,17H20M12,22H18M34,5Q24,11 21.5,28M34,5Q36,17 23.5,21',
    name: "Scribe's Seat",
    when: 'Every flood',
    permanent: true,
    cost: cost('scribesSeat'),
    text: (r) => `Draw ${count(r.scribesSeatCards, 'extra card')} each flood.`,
  },
  springTide: {
    id: 'springTide',
    mark: 'M25,5A8.5,8.5 0 1 0 30.5,17A7,7 0 0 1 25,5ZM5,27Q10,22.5 15,27T25,27T35,27M5,34Q10,29.5 15,34T25,34T35,34',
    name: 'Spring Tide',
    when: 'At once',
    permanent: false,
    cost: cost('springTide'),
    text: (r) =>
      `Add a strength ${r.springTideStrength} Current card to your hand permanently. Not counted in the limit of ${r.guildLimit}.`,
  },
  tenantsUnion: {
    id: 'tenantsUnion',
    mark: 'M4,33V24L10.5,18.5L17,24V33ZM23,33V24L29.5,18.5L36,24V33ZM13.5,16V12L20,6.5L26.5,12V16M17,30H23',
    name: "Tenants' Union",
    when: 'Every flood',
    permanent: true,
    cost: cost('tenantsUnion'),
    text: (r) => `Your Settles cost ${r.tenantsUnionDiscount} less, to a minimum of 0.`,
  },
  fanCharter: {
    id: 'fanCharter',
    mark: 'M20,5V13M20,13L6,33M20,13L13,33M20,13V33M20,13L27,33M20,13L34,33M4,37Q8,34 12,37T20,37T28,37T36,37',
    name: 'Fan Charter',
    when: 'At the end',
    permanent: true,
    cost: cost('fanCharter'),
    text: (r) => `Score ${count(r.fanCharterPoints, 'point')} for each of your pieces in tiers IV and V.`,
  },
  causeway: {
    id: 'causeway',
    mark: 'M4,14H36M4,19H36M7,19V33M33,19V33M7,33a6.5,8 0 0 1 13,0a6.5,8 0 0 1 13,0M20,19V25',
    name: 'Causeway',
    when: 'At the end',
    permanent: true,
    cost: cost('causeway'),
    text: (r) => `Score ${count(r.causewayPoints, 'point')} for each tier where you have a piece.`,
  },
  siltRights: {
    id: 'siltRights',
    mark: 'M5,12Q12.5,8 20,12T35,12M5,20Q12.5,16 20,20T35,20M5,28Q12.5,24 20,28T35,28M10,34h.1M20,35h.1M30,34h.1',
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
