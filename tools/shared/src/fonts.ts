import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { FONTS } from '@game/data';

const find = createRequire(import.meta.url).resolve;

interface Face {
  family: string;
  folder: string;
  weight: number;
  style?: 'italic';
}

const FACES: Face[] = [
  { family: FONTS.title, folder: 'young-serif', weight: 400 },
  { family: FONTS.reading, folder: 'source-serif-4', weight: 400 },
  { family: FONTS.reading, folder: 'source-serif-4', weight: 400, style: 'italic' },
  { family: FONTS.reading, folder: 'source-serif-4', weight: 600 },
  { family: FONTS.rules, folder: 'ibm-plex-sans-condensed', weight: 400 },
  { family: FONTS.rules, folder: 'ibm-plex-sans-condensed', weight: 500 },
  { family: FONTS.rules, folder: 'ibm-plex-sans-condensed', weight: 600 },
  { family: FONTS.rules, folder: 'ibm-plex-sans-condensed', weight: 700 },
];

/** Characters each font file covers, as published with the fonts. */
const RANGES = {
  latin:
    'U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD',
  'latin-ext':
    'U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+0304,U+0308,U+0329,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C0,U+2113',
};

/** The game's fonts as CSS with the files inside it, so a single HTML page or PDF needs nothing else. */
export function embeddedFonts(): string {
  return FACES.flatMap((face) =>
    Object.entries(RANGES).map(([subset, range]) => {
      const file = `@fontsource/${face.folder}/files/${face.folder}-${subset}-${face.weight}-${face.style ?? 'normal'}.woff2`;
      const data = readFileSync(find(file)).toString('base64');
      return `@font-face{font-family:'${face.family}';font-style:${face.style ?? 'normal'};font-weight:${face.weight};src:url(data:font/woff2;base64,${data}) format('woff2');unicode-range:${range}}`;
    }),
  ).join('\n');
}
