import { tidyText } from '@game/online';
import { z } from 'zod';

/** One line of text that must say something. */
export const line = (longest: number, missing: string) =>
  z
    .string(missing)
    .transform((text) => tidyText(text, longest))
    .pipe(z.string().min(1, missing));

/** One line that may be left empty. */
export const spareLine = (longest: number) => z.string().transform((text) => tidyText(text, longest));

/** Several lines, with the invisible characters of each taken out. */
export const paragraphs = (longest: number) =>
  z.string().transform((text) =>
    text
      .slice(0, longest * 2)
      .split(/\r?\n/)
      .map((each) => tidyText(each, longest))
      .join('\n')
      .trim()
      .slice(0, longest),
  );
