/** The six kinds of player described for the C reference. */
export const STYLES = ['random', 'aggressive', 'defensive', 'economic', 'negotiator', 'strategist'] as const;
export type Style = (typeof STYLES)[number];

export const DIFFICULTIES = ['easy', 'normal', 'hard'] as const;
export type Difficulty = (typeof DIFFICULTIES)[number];

export const DIFFICULTY_TEXT: Record<Difficulty, { name: string; text: string }> = {
  easy: { name: 'Easy', text: 'Learning too. Often misjudges the river.' },
  normal: { name: 'Normal', text: 'A mix of characters, each with its own plan.' },
  hard: { name: 'Hard', text: 'Imagines what you might commit and plans against it.' },
};

/** What a kind of player cares about. 1 is an even-handed view; more means keener. */
export interface Temperament {
  /** How much points from flooded stilthouses attract it. */
  stilts: number;
  /** How much it wants to keep its steadings dry. */
  safety: number;
  /** How much it likes grain. */
  grain: number;
  /** How much it wants to build levees. */
  levees: number;
  /** How much it likes guild cards. */
  guild: number;
  /** How much a rival's loss counts as its own gain. */
  spite: number;
  /** How dearly it holds its cards. Low spends freely. */
  thrift: number;
  /** Chance, each Parley, of proposing a deal. */
  dealing: number;
  /** Chance of keeping a pledge that has become inconvenient. */
  honour: number;
}

export const TEMPERAMENTS: Record<Exclude<Style, 'random'>, Temperament> = {
  aggressive: { stilts: 1.25, safety: 0.7, grain: 0.9, levees: 0.5, guild: 0.8, spite: 1.2, thrift: 0.5, dealing: 0.15, honour: 0.6 },
  defensive: { stilts: 0.9, safety: 1.4, grain: 1, levees: 1.5, guild: 0.9, spite: 0.3, thrift: 1.2, dealing: 0.2, honour: 0.9 },
  economic: { stilts: 0.9, safety: 1.1, grain: 1.3, levees: 0.9, guild: 1.3, spite: 0.3, thrift: 1.2, dealing: 0.25, honour: 0.85 },
  negotiator: { stilts: 1, safety: 1, grain: 1, levees: 1, guild: 1, spite: 0.5, thrift: 1, dealing: 0.8, honour: 0.9 },
  strategist: { stilts: 1, safety: 1, grain: 1, levees: 1, guild: 1, spite: 0.8, thrift: 1, dealing: 0.35, honour: 0.85 },
};

/** What to expect of a player whose character is unknown. */
export const TYPICAL: Temperament = { ...TEMPERAMENTS.strategist, spite: 0.5 };

/** How well a bot plays. Errors are in points: how far its judgement of an action or a tier may stray. */
export interface Skill {
  worksError: number;
  stakeError: number;
  /** Chance of taking an action without thinking at all. */
  blunder: number;
  /** How many floods ahead it thinks when it builds. */
  horizon: number;
  /** Builds where the river is likely to run. Without it, every turning is taken to be equally likely. */
  readsRiver: boolean;
  /** Thinks of the next action before taking this one, and saves up for it. */
  plansAhead: boolean;
  /** Tries many plans against guesses at what the others have committed. */
  search: boolean;
}

export const SKILLS: Record<Difficulty, Skill> = {
  easy: { worksError: 1.6, stakeError: 1.8, blunder: 0.2, horizon: 3, readsRiver: true, plansAhead: false, search: false },
  normal: { worksError: 0.35, stakeError: 0.4, blunder: 0, horizon: 6, readsRiver: true, plansAhead: false, search: false },
  hard: { worksError: 0, stakeError: 0, blunder: 0, horizon: 6, readsRiver: true, plansAhead: true, search: true },
};
