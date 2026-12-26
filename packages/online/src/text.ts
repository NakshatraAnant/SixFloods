import { listOf } from '@game/data';
import { CODE_LENGTH, CODE_LETTERS } from './limits.ts';

/** Characters that take no space or turn the reading direction, which could make one name pass for another. */
const HIDDEN = /[\p{Cc}\p{Cf}\p{Co}\p{Cn}\p{Zl}\p{Zp}]/gu;

/** Text as typed by a stranger, made safe to put in a line: one line, single spaces, nothing invisible. */
export function tidyText(text: string, length: number): string {
  const clean = text.normalize('NFC').replace(/\s+/gu, ' ').replace(HIDDEN, '').replace(/ +/g, ' ').trim();
  return [...clean].slice(0, length).join('').trim();
}

const codeLetters = (text: string) => [...text.toUpperCase().replace(/[\s-]/g, '')];

/** Accepts a code however it was typed: small letters, spaces or dashes. Null if it cannot be one. */
export function readCode(text: string): string | null {
  const code = codeLetters(text);
  return code.length === CODE_LENGTH && code.every((letter) => CODE_LETTERS.includes(letter)) ? code.join('') : null;
}

/** Why something typed cannot be a code, for whoever typed it. */
export function whyNoCode(text: string): string {
  const { length } = codeLetters(text);
  if (length === CODE_LENGTH) {
    const left = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'].filter((letter) => !CODE_LETTERS.includes(letter));
    return `No room has that code. Codes leave out ${listOf(left)}.`;
  }
  return `${length === 0 ? 'Type the code first.' : 'That is not a whole code.'} A code has ${CODE_LENGTH} letters and numbers.`;
}
