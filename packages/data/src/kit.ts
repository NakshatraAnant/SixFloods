import { RULES } from './rules.ts';
import { hostScript } from './teaching.ts';

/** The files of the print kit: what each is called and what someone gets by printing it. */
export interface KitFile {
  name: string;
  title: string;
  holds: string;
}

export const KIT = [
  {
    name: '01-first-table-kit.pdf',
    title: 'First-table kit',
    holds: 'Everything for a first game: the board, cards, pieces and one page of rules. Black and white, on one side of the paper.',
  },
  { name: '02-board.pdf', title: 'Board', holds: 'The full-size board on A4 sheets to join, and a small one for A3.' },
  { name: '03-cards.pdf', title: 'Cards', holds: 'Every card of the full game. Print on both sides, flipped on the long edge.' },
  { name: '04-house-boards.pdf', title: 'House boards', holds: 'One for each House, with its power and what everything costs.' },
  { name: '05-tokens-and-pieces.pdf', title: 'Tokens and pieces', holds: 'Grain, silt, seals, levees, the river, and houses to fold.' },
  { name: '06-rulebook.pdf', title: 'Rulebook', holds: 'Every rule, with pictures and a worked example.' },
  { name: '07-host-script.pdf', title: 'Host script', holds: `One page for teaching the game in ${hostScript(RULES).minutes} minutes.` },
  { name: '08-session-sheet.pdf', title: 'Session sheet', holds: 'One page for writing down what happened.' },
] as const satisfies readonly KitFile[];

export type KitName = (typeof KIT)[number]['name'];

/** The one file that is enough for a first game. */
export const FIRST_KIT: KitName = '01-first-table-kit.pdf';
/** All of them in one download. */
export const WHOLE_KIT = 'print-kit.zip';
