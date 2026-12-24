import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { basename, dirname, join } from 'node:path';
import { type Canvas, createCanvas } from '@napi-rs/canvas';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

const root = dirname(createRequire(import.meta.url).resolve('pdfjs-dist/package.json'));

export async function openPdf(path: string) {
  return getDocument({
    data: new Uint8Array(readFileSync(path)),
    standardFontDataUrl: `${join(root, 'standard_fonts').replaceAll('\\', '/')}/`,
    cMapUrl: `${join(root, 'cmaps').replaceAll('\\', '/')}/`,
    verbosity: 0,
  }).promise;
}

/** Draws one page as a picture. */
export async function drawPage(path: string, number: number, dotsPerInch: number): Promise<Canvas> {
  const pdf = await openPdf(path);
  const page = await pdf.getPage(number);
  const viewport = page.getViewport({ scale: dotsPerInch / 72 });
  const canvas = createCanvas(Math.round(viewport.width), Math.round(viewport.height));
  await page.render({ canvas: canvas as never, viewport }).promise;
  await pdf.loadingTask.destroy();
  return canvas;
}

/** Saves every page of a PDF as a picture, to be looked at. */
export async function savePictures(path: string, folder: string, dotsPerInch = 60): Promise<string[]> {
  mkdirSync(folder, { recursive: true });
  const pdf = await openPdf(path);
  const files: string[] = [];
  for (let number = 1; number <= pdf.numPages; number++) {
    const canvas = await drawPage(path, number, dotsPerInch);
    const file = join(folder, `${basename(path, '.pdf')}-${String(number).padStart(2, '0')}.png`);
    writeFileSync(file, canvas.toBuffer('image/png'));
    files.push(file);
  }
  await pdf.loadingTask.destroy();
  return files;
}
