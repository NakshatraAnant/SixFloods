import type { Rules } from './rules.ts';

export const WORKS_ACTIONS = ['settle', 'raise', 'embank', 'commission', 'tithe', 'gather'] as const;
export type WorksActionId = (typeof WORKS_ACTIONS)[number];

export interface WorksActionText {
  id: WorksActionId;
  name: string;
  cost: (rules: Rules) => string;
  /** The cost, short enough to stand beside the name. */
  price: (rules: Rules) => string;
  /** What fits under the name on a phone. */
  tiny: (rules: Rules) => string;
  text: (rules: Rules) => string;
  /** One line for mats and House boards. */
  short: (rules: Rules) => string;
  /** The fewest words that still help, for reference cards. */
  brief: (rules: Rules) => string;
}

export const ACTION_TEXT: Record<WorksActionId, WorksActionText> = {
  settle: {
    id: 'settle',
    name: 'Settle',
    cost: (r) => `${r.settleBaseCost} grain + the district's silt`,
    price: (r) => `${r.settleBaseCost} grain + silt`,
    tiny: (r) => `${r.settleBaseCost} grain + silt`,
    text: () => 'Place a steading from your supply in a free slot where you have no piece.',
    short: () => 'Place a steading in a free slot',
    brief: () => 'Place a steading',
  },
  raise: {
    id: 'raise',
    name: 'Raise',
    cost: (r) => `${r.raiseCost} grain`,
    price: (r) => `${r.raiseCost} grain`,
    tiny: (r) => `${r.raiseCost} grain`,
    text: () => 'Replace one of your steadings with a stilthouse. The steading returns to your supply.',
    short: () => 'Turn a steading into a stilthouse',
    brief: () => 'Steading to stilthouse',
  },
  embank: {
    id: 'embank',
    name: 'Embank',
    cost: (r) => `${r.embankCost} grain`,
    price: (r) => `${r.embankCost} grain`,
    tiny: (r) => `${r.embankCost} grain`,
    text: () => 'Place a levee where you have a steading and there is no levee.',
    short: () => 'Place a levee where you have a steading',
    brief: () => 'Place a levee',
  },
  commission: {
    id: 'commission',
    name: 'Commission',
    cost: () => 'The cost on the card',
    price: () => 'on the card',
    tiny: () => 'A guild card',
    text: (r) => `Take a face-up guild card and refill the row. You may hold ${r.guildLimit} at most.`,
    short: () => 'Take a guild card from the row',
    brief: () => 'Take a guild card',
  },
  tithe: {
    id: 'tithe',
    name: 'Tithe',
    cost: (r) => `${r.titheCost} grain`,
    price: (r) => `${r.titheCost} grain`,
    tiny: (r) => `${r.titheCost} grain, score ${r.tithePoints}`,
    text: (r) => `Score ${r.tithePoints}. Once per flood.`,
    short: (r) => `Score ${r.tithePoints}, once per flood`,
    brief: (r) => `Score ${r.tithePoints}, once per flood`,
  },
  gather: {
    id: 'gather',
    name: 'Gather',
    cost: () => 'Free',
    price: () => 'free',
    tiny: (r) => `${r.gatherGrain} grain or ${r.gatherCards} cards`,
    text: (r) => `Take ${r.gatherGrain} grain, or draw ${r.gatherCards} Current cards.`,
    short: (r) => `Take ${r.gatherGrain} grain or draw ${r.gatherCards} cards`,
    brief: (r) => `${r.gatherGrain} grain or ${r.gatherCards} cards`,
  },
};

export const ACTION_LIST: WorksActionText[] = WORKS_ACTIONS.map((id) => ACTION_TEXT[id]);
