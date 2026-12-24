import type { Rules } from './rules.ts';
import { capital, number, plural } from './words.ts';

export const HOUSE_IDS = ['varrun', 'ishel', 'ombrel', 'tiska', 'kesh', 'maroun', 'suvan', 'yalde'] as const;
export type HouseId = (typeof HOUSE_IDS)[number];

/** House marks are drawn in a square box of this size, with this stroke width and round caps. */
export const MARK_BOX = 40;
export const MARK_STROKE = 2.2;

export interface House {
  id: HouseId;
  name: string;
  title: string;
  colour: string;
  /** SVG path in a 40 by 40 box: no fill, stroke width 2.2, round caps. */
  mark: string;
  /** What the mark shows, for screen readers and black-and-white printing. */
  markName: string;
  power: (rules: Rules, playerCount?: number) => string;
  /** A first hint on how to use it. An opinion, not a rule. */
  advice: string;
  /** The power in a few words, for tight spaces. */
  short: (rules: Rules, playerCount?: number) => string;
}

const large = (rules: Rules, playerCount?: number) => (playerCount ?? 0) >= rules.largeTableFrom;

/** Text for a value that may differ at a large table. */
function byTable(rules: Rules, playerCount: number | undefined, normal: number, atLarge: number): string {
  if (normal === atLarge) return String(normal);
  if (playerCount !== undefined) return String(large(rules, playerCount) ? atLarge : normal);
  return `${normal} (${atLarge} with ${rules.largeTableFrom} or more players)`;
}

export const HOUSES: Record<HouseId, House> = {
  varrun: {
    id: 'varrun',
    name: 'Varrun',
    title: 'The Stonewrights',
    colour: '#1F6AA5',
    mark: 'M6,28.4h28M8.8,20h22.4M11.6,11.6h16.8',
    markName: 'three courses of stone',
    advice: 'Put the free levee where you want the river to turn away. If it comes anyway, the levee pays you.',
    power: (r, n) =>
      `Your levees push with strength ${r.varrunLeveeStrength}. After Works, place ${number(r.varrunFreeLevees)} free ${plural(r.varrunFreeLevees, 'levee')} in a district where you have any piece and there is no levee. Score ${byTable(r, n, r.varrunLeveePoints, r.varrunLeveePointsLargeTable)} when your levee takes a flood.`,
    short: (r, n) =>
      `Levees push ${r.varrunLeveeStrength}. ${capital(number(r.varrunFreeLevees))} free ${plural(r.varrunFreeLevees, 'levee')} after Works. Score ${byTable(r, n, r.varrunLeveePoints, r.varrunLeveePointsLargeTable)} when one takes a flood.`,
  },
  ishel: {
    id: 'ishel',
    name: 'Ishel',
    title: 'The Reed Court',
    colour: '#D9622B',
    mark: 'M20,34V6M11.6,34Q11.6,17.2 7.4,10.2M28.4,34Q28.4,17.2 32.6,10.2',
    markName: 'three reeds',
    advice: 'Settle every flood. Cheap steadings spread fast, and some of them will be beside the river.',
    power: (r) => `Your first Settle each flood costs ${r.ishelDiscount} less, to a minimum of 0.`,
    short: (r) => `First Settle each flood costs ${r.ishelDiscount} less.`,
  },
  ombrel: {
    id: 'ombrel',
    name: 'Ombrel',
    title: 'The Granary',
    colour: '#C99312',
    mark: 'M8.8,31.2V18.6Q20,0.4 31.2,18.6V31.2ZM8.8,24.2h22.4',
    markName: 'a domed granary',
    advice: 'You start poor. Get a piece beside the river early, and the extra grain adds up.',
    power: (r) => `At Harvest, if any of your pieces is beside the river, take ${r.ombrelGrain} extra grain.`,
    short: (r) => `Beside the river at Harvest: ${r.ombrelGrain} extra grain.`,
  },
  tiska: {
    id: 'tiska',
    name: 'Tiska',
    title: 'The Ferrymen',
    colour: '#12977F',
    mark: 'M6,21.4Q20,36.8 34,21.4M20,28.4V6L29.8,18.6H20',
    markName: 'a ferry under sail',
    advice: 'Settle where there is room, then slide to where you think the river will pay.',
    power: (r, n) => {
      const slides = large(r, n) ? r.tiskaSlidesLargeTable : r.tiskaSlides;
      const differs = n === undefined && r.tiskaSlides !== r.tiskaSlidesLargeTable;
      const more = differs ? ` With ${r.largeTableFrom} or more players you may slide ${number(r.tiskaSlidesLargeTable)}.` : '';
      return `After Works, you may slide ${number(slides)} ${plural(slides, 'steading')} to the next district west or east in the same tier, if it has a free slot and you have no piece there.${more}`;
    },
    short: (r, n) => {
      const slides = large(r, n) ? r.tiskaSlidesLargeTable : r.tiskaSlides;
      return `After Works, slide ${number(slides)} ${plural(slides, 'steading')} one district west or east.`;
    },
  },
  kesh: {
    id: 'kesh',
    name: 'Kesh',
    title: 'The Sluice Guild',
    colour: '#7A4B8F',
    mark: 'M8.8,6V34M31.2,6V34M8.8,17.2H31.2M20,17.2V6',
    markName: 'a sluice gate',
    advice: 'Everyone will see which card has the marker, but not which way it points. Save a strong card for it.',
    power: (r) => `After committing, put the Sluice marker on one of your committed cards. It pushes ${r.keshSluice} harder.`,
    short: (r) => `The Sluice marker makes one committed card push ${r.keshSluice} harder.`,
  },
  maroun: {
    id: 'maroun',
    name: 'Maroun',
    title: 'The Tide-Readers',
    colour: '#3D4F5C',
    mark: 'M31.9,20A11.9,11.9 0 1 1 8.1,20A11.9,11.9 0 1 1 31.9,20M8.1,20Q14.4,13 20,20T31.9,20',
    markName: 'a wave in a circle',
    advice: 'You know more than anyone about where the last flood should end. Start steering early.',
    power: (r) => `Take ${r.marounProphecies} prophecies instead of ${r.propheciesDealt}.`,
    short: (r) => `${r.marounProphecies} prophecies instead of ${r.propheciesDealt}.`,
  },
  suvan: {
    id: 'suvan',
    name: 'Suvan',
    title: 'The Drowned',
    colour: '#A8385A',
    mark: 'M6,18.6Q13,11.6 20,18.6T34,18.6M13,24.2V34H27V24.2',
    markName: 'a house under a wave',
    advice: "Losing steadings pays you. Settle cheaply in the river's way, and do not look too pleased.",
    power: (r) => `When a flood takes one of your steadings, score ${r.suvanLostSteadingPoints} instead of ${r.lostSteadingPoints}.`,
    short: (r) => `Score ${r.suvanLostSteadingPoints}, not ${r.lostSteadingPoints}, for each steading a flood takes.`,
  },
  yalde: {
    id: 'yalde',
    name: 'Yalde',
    title: 'The Mapmakers',
    colour: '#6B7F2A',
    mark: 'M20,6L31.2,32.6L20,25.6L8.8,32.6Z',
    markName: 'a compass needle',
    advice: 'Wait to see where the first tiers send the river. Then turn a card if it helps you.',
    power: (r) =>
      `Draw ${r.yaldeCards} extra card each flood. After tier ${['I', 'II', 'III', 'IV', 'V'][r.yaldeTurnsAfterTier - 1]} resolves, you may turn round one of your unrevealed cards.`,
    short: (r) =>
      `Draw ${r.yaldeCards} extra card each flood. After tier ${['I', 'II', 'III', 'IV', 'V'][r.yaldeTurnsAfterTier - 1]}, may turn round one unrevealed card.`,
  },
};

export const HOUSE_LIST: House[] = HOUSE_IDS.map((id) => HOUSES[id]);
