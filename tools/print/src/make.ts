import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { allSections, PRODUCT_NAME, type Rules, rulebook } from '@game/data';
import { openBrowser } from '../../shared/src/browser.ts';
import { asPage } from './document.tsx';
import type { PageNumbers } from './files/rulebook.tsx';
import { FILES, type PrintFile } from './files.tsx';
import { wordsOutOfPlace } from './fits.ts';
import { openPdf } from './pictures.ts';
import { printStyle } from './style.ts';

export interface Made {
  file: PrintFile;
  path: string;
  /** Words that leave their box or run into each other. Empty when all is well. */
  problems: string[];
}

/** The page on which every section of the rulebook starts, read from the finished PDF. */
export async function sectionPages(path: string, rules: Rules): Promise<PageNumbers> {
  const pdf = await openPdf(path);
  const places = await pdf.getDestinations();
  const pages: PageNumbers = new Map();
  for (const { section } of allSections(rulebook(rules))) {
    const place = places.get(section.id);
    if (place?.[0]) pages.set(section.id, (await pdf.getPageIndex(place[0])) + 1);
  }
  await pdf.loadingTask.destroy();
  return pages;
}

/** Draws the PDFs into a folder and reports every word that does not fit. */
export async function makeFiles(folder: string, rules: Rules, only: string[] = [], done?: (made: Made) => void): Promise<Made[]> {
  mkdirSync(folder, { recursive: true });
  const style = printStyle(`${PRODUCT_NAME}, rules version ${rules.version}`);
  const browser = await openBrowser();
  const make = async (file: PrintFile): Promise<Made> => {
    const path = join(folder, file.name);
    const page = await browser.newPage();
    const lay = async (pages: PageNumbers) => {
      await page.setContent(asPage(file.title, file.body(rules, pages), style), { waitUntil: 'load' });
      // tsx names functions with a helper that the page does not have.
      await page.evaluate('globalThis.__name = (f) => f; document.fonts.ready.then(() => undefined)');
      await page.pdf({ path, preferCSSPageSize: true, printBackground: true, tagged: true });
    };
    await page.emulateMedia({ media: 'print' });
    await lay(new Map());
    // Page numbers all take the same room, so filling them in moves nothing.
    if (file.contents) await lay(await sectionPages(path, rules));
    const made = { file, path, problems: await wordsOutOfPlace(page) };
    await page.close();
    done?.(made);
    return made;
  };
  const waiting = FILES.filter((file) => only.length === 0 || only.includes(file.name.slice(0, 2)));
  const made: Made[] = [];
  const worker = async () => {
    for (let file = waiting.shift(); file; file = waiting.shift()) made.push(await make(file));
  };
  try {
    // A few at a time: drawing all eight at once needs more memory than a small laptop can spare.
    await Promise.all(Array.from({ length: 3 }, worker));
    return made.sort((a, b) => a.file.name.localeCompare(b.file.name));
  } finally {
    await browser.close();
  }
}
