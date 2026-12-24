import type { Side } from './board.ts';
import type { HouseId } from './houses.ts';
import type { OmenId } from './cards.ts';

/**
 * The worked example: one full reveal, used as an engine test, in the rulebook and on the host script.
 * District names are resolved through board.ts, so a renamed district stays correct everywhere.
 */
export interface ExampleCard {
  player: string;
  tier: number;
  side: Side;
  strength: number;
  sluice?: boolean;
}

export const EXAMPLE = {
  flood: 3,
  omen: 'wind-E' as OmenId,
  players: [
    { name: 'Mira', house: 'kesh' },
    { name: 'Joel', house: 'varrun' },
    { name: 'Asha', house: 'suvan' },
    { name: 'Ben', house: 'yalde' },
  ] satisfies { name: string; house: HouseId }[],
  oldBed: ['Bellwether', 'Tern Market', 'Marl Cross', 'The Shallows', 'Drum Mouth'],
  levees: [{ player: 'Joel', district: 'Marl Cross' }],
  cards: [
    { player: 'Mira', tier: 1, side: 'W', strength: 2 },
    { player: 'Joel', tier: 1, side: 'E', strength: 1 },
    { player: 'Asha', tier: 1, side: 'E', strength: 2 },
    { player: 'Asha', tier: 2, side: 'W', strength: 1 },
    { player: 'Mira', tier: 2, side: 'E', strength: 5, sluice: true },
    { player: 'Ben', tier: 4, side: 'W', strength: 3 },
    { player: 'Mira', tier: 4, side: 'E', strength: 3 },
    { player: 'Ben', tier: 5, side: 'W', strength: 2 },
    { player: 'Asha', tier: 5, side: 'W', strength: 4 },
    { player: 'Joel', tier: 5, side: 'E', strength: 4 },
  ] satisfies ExampleCard[] as ExampleCard[],
  result: [
    { west: 2, east: 5, to: 'Bellwether', spent: ['Joel', 'Asha'], kept: ['Mira'] },
    { west: 3, east: 7, to: 'Sedge Gate', spent: ['Mira'], kept: ['Asha'] },
    { west: 0, east: 3, to: 'Heron Stair', spent: [], kept: [] },
    { west: 3, east: 3, to: 'Long Reed', spent: ['Mira'], kept: ['Ben'] },
    { west: 6, east: 4, to: 'Eel Mouth', spent: ['Ben', 'Asha'], kept: ['Joel'] },
  ],
  beside: ['Upper Weir', 'Tern Market', 'Marl Cross', 'Clay Pits', 'Drum Mouth', 'Last Light'],
};
