import type { Rules } from '@game/data';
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
  body: (rules: Rules, pages: PageNumbers) => ReactNode;
  /** True when it has a contents page, which can only be filled in once the rest has been laid out. */
  contents?: boolean;
}

/** The eight PDFs, in the order they are numbered. */
export const FILES: PrintFile[] = [
  { name: '01-first-table-kit.pdf', title: 'First-table kit', body: firstTableKit },
  { name: '02-board.pdf', title: 'Board', body: boardFile },
  { name: '03-cards.pdf', title: 'Cards', body: cardsFile },
  { name: '04-house-boards.pdf', title: 'House boards', body: houseBoards },
  { name: '05-tokens-and-pieces.pdf', title: 'Tokens and pieces', body: tokensFile },
  { name: '06-rulebook.pdf', title: 'Rulebook', body: rulebookFile, contents: true },
  { name: '07-host-script.pdf', title: 'Host script', body: hostScriptFile },
  { name: '08-session-sheet.pdf', title: 'Session sheet', body: sessionSheet },
];
