import { KIT, type KitName, type Rules } from '@game/data';
import type { ReactNode } from 'react';
import { boardFile } from './files/board.tsx';
import { cardsFile } from './files/cards.tsx';
import { firstTableKit } from './files/firstTable.tsx';
import { hostScriptFile } from './files/hostScript.tsx';
import { houseBoards } from './files/houseBoards.tsx';
import { type PageNumbers, rulebookFile } from './files/rulebook.tsx';
import { sessionSheet } from './files/sessionSheet.tsx';
import { tokensFile } from './files/tokens.tsx';

export interface PrintFile {
  name: string;
  title: string;
  body: Body;
  /** True when it has a contents page, which can only be filled in once the rest has been laid out. */
  contents: boolean;
}

type Body = (rules: Rules, pages: PageNumbers) => ReactNode;

const BODIES: Record<KitName, Body> = {
  '01-first-table-kit.pdf': firstTableKit,
  '02-board.pdf': boardFile,
  '03-cards.pdf': cardsFile,
  '04-house-boards.pdf': houseBoards,
  '05-tokens-and-pieces.pdf': tokensFile,
  '06-rulebook.pdf': rulebookFile,
  '07-host-script.pdf': hostScriptFile,
  '08-session-sheet.pdf': sessionSheet,
};

/** The eight PDFs, in the order they are numbered. */
export const FILES: PrintFile[] = KIT.map(({ name, title }) => ({
  name,
  title,
  body: BODIES[name],
  contents: name === '06-rulebook.pdf',
}));
