import { allSections, type CardDeck, cardCounts, type Rules, rulebook } from '@game/data';
import { CARD_LONG, CARD_SHORT } from '@game/ui';
import { OPS, type PDFDocumentProxy, type PDFPageProxy } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { GRID } from './cards.tsx';
import { type Made, sectionPages } from './make.ts';
import { drawPage, openPdf } from './pictures.ts';
import { PAPER, type Paper } from './sheet.tsx';

const POINTS_PER_MM = 72 / 25.4;

/** What each file must hold, page by page. The rulebook may be any length. */
const PAGES: Record<string, Partial<Record<Paper, number>>> = {
  '01': { a4: 20, 'a4-wide': 4 },
  '02': { 'a4-wide': 10, 'a3-wide': 1 },
  '03': { a4: 48 },
  '04': { 'a4-wide': 8 },
  '05': { a4: 7 },
  '07': { a4: 1 },
  '08': { 'a4-wide': 1 },
};

/** The small print at the foot of every card says what it is, so the cards can be counted in the finished PDF. */
const FEET: Record<CardDeck, RegExp> = {
  current: /, Current card \d+ of \d+/g,
  springTide: /Spring Tide card \d+ of \d+/g,
  guild: /Guild card \d+ of \d+/g,
  omen: /Omen card \d+ of \d+/g,
  prophecy: /Prophecy card \d+ of \d+/g,
  reference: /Reference card \d+ of \d+/g,
};
const DECK_NAMES: Record<CardDeck, string> = {
  current: 'Current cards',
  springTide: 'Spring Tide cards',
  guild: 'guild cards',
  omen: 'omen cards',
  prophecy: 'prophecy cards',
  reference: 'reference cards',
};

interface Words {
  text: string;
  x: number;
  y: number;
}

async function wordsOn(page: PDFPageProxy): Promise<Words[]> {
  const { items } = await page.getTextContent();
  return items.flatMap((item) =>
    'str' in item && item.str.trim() ? [{ text: item.str, x: item.transform[4], y: item.transform[5] }] : [],
  );
}

const joined = (words: Words[]) =>
  words
    .map((w) => w.text)
    .join(' ')
    .replace(/\s+/g, ' ');

function paperOf(page: PDFPageProxy): Paper | null {
  const { width, height } = page.getViewport({ scale: 1 });
  const same = (a: number, b: number) => Math.abs(a - b * POINTS_PER_MM) < 1;
  return (Object.keys(PAPER) as Paper[]).find((name) => same(width, PAPER[name].width) && same(height, PAPER[name].height)) ?? null;
}

const PICTURES = new Set<number>([OPS.paintImageXObject, OPS.paintInlineImageXObject, OPS.paintImageMaskXObject]);

/** Page sizes, page counts, the check ruler, and no pictures: everything must be lines and type. */
async function checkPages(name: string, pdf: PDFDocumentProxy, problems: string[]): Promise<Words[][]> {
  const found: Partial<Record<Paper, number>> = {};
  const words: Words[][] = [];
  for (let number = 1; number <= pdf.numPages; number++) {
    const page = await pdf.getPage(number);
    const paper = paperOf(page);
    if (paper) found[paper] = (found[paper] ?? 0) + 1;
    else problems.push(`${name}: page ${number} is not A4 or A3.`);
    words.push(await wordsOn(page));
    const { fnArray } = await page.getOperatorList();
    if (fnArray.some((op) => PICTURES.has(op))) problems.push(`${name}: page ${number} holds a picture instead of lines.`);
    page.cleanup();
  }
  const wanted = PAGES[name.slice(0, 2)];
  if (wanted) {
    for (const paper of Object.keys(PAPER) as Paper[]) {
      if ((found[paper] ?? 0) !== (wanted[paper] ?? 0))
        problems.push(`${name}: ${found[paper] ?? 0} pages of ${paper} paper, and there should be ${wanted[paper] ?? 0}.`);
    }
  }
  if (!joined(words[0]!).includes('This bar must measure 50 mm')) problems.push(`${name}: the first page has no check ruler.`);
  return words;
}

function checkCounts(name: string, words: Words[][], rules: Rules, problems: string[]) {
  const all = words.map(joined).join(' ');
  const wanted = cardCounts(rules);
  for (const deck of Object.keys(wanted) as CardDeck[]) {
    const found = all.match(FEET[deck]) ?? [];
    if (found.length !== wanted[deck]) problems.push(`${name}: ${found.length} ${DECK_NAMES[deck]}, and there should be ${wanted[deck]}.`);
  }
}

/** Reference cards are the only ones with words on both sides, so they show whether fronts and backs line up. */
function checkDuplex(name: string, words: Words[][], problems: string[]) {
  const [front, back] = [words[words.length - 2]!, words[words.length - 1]!];
  const near = (a: number, b: number) => Math.abs(a - b) < 2;
  const mirrored = front
    .filter((w) => w.text === 'A flood')
    .every((f) =>
      back.some((b) => {
        const inset = 4.5;
        const left = f.x / POINTS_PER_MM - inset;
        const behind = PAPER.a4.width - CARD_SHORT - left;
        return b.text === 'Works' && near(b.x / POINTS_PER_MM - inset, behind) && near(b.y, f.y);
      }),
    );
  if (!mirrored) problems.push(`${name}: the reference cards and their backs do not line up.`);
}

/** Four dots to the millimetre puts every card on whole dots, so two cards can be compared dot by dot. */
const DOTS = 4;
/** Far less than the smallest mark an eye could find. */
const STRAY_DOTS = 5;

/** True when two dots differ plainly in red, green or blue. */
function unlike(a: Uint8ClampedArray, at: number, b: Uint8ClampedArray, other: number): boolean {
  return [0, 1, 2].some((k) => Math.abs(a[at + k]! - b[other + k]!) > 60);
}

/** Every Current back, Spring Tides included, must look the same as the others, and the same upside down. */
export async function checkBacks(name: string, path: string, pages: number[], problems: string[]) {
  const [w, h] = [CARD_SHORT * DOTS, CARD_LONG * DOTS];
  let first: Uint8ClampedArray | null = null;
  for (const number of pages) {
    const canvas = await drawPage(path, number, DOTS * 25.4);
    const context = canvas.getContext('2d');
    for (let i = 0; i < GRID.columns * GRID.rows; i++) {
      const x = (GRID.left + (i % GRID.columns) * CARD_SHORT) * DOTS;
      const y = (GRID.top + Math.floor(i / GRID.columns) * CARD_LONG) * DOTS;
      const { data } = context.getImageData(x, y, w, h);
      first ??= data;
      const base = first;
      let apart = 0;
      let turned = 0;
      const dots = w * h;
      for (let dot = 0; dot < dots; dot++) {
        const at = dot * 4;
        const across = (dots - 1 - dot) * 4;
        if (unlike(data, at, base, at)) apart++;
        if (unlike(data, at, data, across)) turned++;
      }
      if (apart > STRAY_DOTS) problems.push(`${name}: a Current back on page ${number} differs from the others.`);
      if (turned > STRAY_DOTS) problems.push(`${name}: a Current back on page ${number} looks different upside down.`);
    }
  }
}

async function checkContents(name: string, path: string, words: Words[][], rules: Rules, problems: string[]) {
  const pages = await sectionPages(path, rules);
  const contents = joined(words[1]!);
  for (const { section, depth } of allSections(rulebook(rules))) {
    const page = pages.get(section.id);
    if (depth < 3 && !contents.includes(`${section.title} ${page}`))
      problems.push(`${name}: the contents page is wrong about “${section.title}”.`);
  }
}

/** Everything that can be checked in the finished PDFs. Returns the faults in plain words. */
export async function checkFiles(made: Made[], rules: Rules): Promise<string[]> {
  const problems = made.flatMap(({ file, problems: found }) => found.map((words) => `${file.name}: ${words}`));
  for (const { file, path } of made) {
    const pdf = await openPdf(path);
    const words = await checkPages(file.name, pdf, problems);
    await pdf.loadingTask.destroy();
    if (file.name.startsWith('03')) {
      checkCounts(file.name, words, rules, problems);
      checkDuplex(file.name, words, problems);
      // The backs follow the two test pages: the first sheet, and the last one, which holds the Spring Tides.
      const sheets = Math.ceil((cardCounts(rules).current + cardCounts(rules).springTide) / (GRID.columns * GRID.rows));
      await checkBacks(file.name, path, [4, 2 + 2 * sheets], problems);
    }
    if (file.contents) await checkContents(file.name, path, words, rules, problems);
  }
  return problems;
}
