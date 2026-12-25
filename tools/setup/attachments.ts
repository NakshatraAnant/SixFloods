import { mkdirSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { openPdf } from '../print/src/pictures.ts';

export const BLUEPRINT = 'Six_Floods_Blueprint.pdf';
/** The files the brief says are attached inside the blueprint. */
export const WANTED: readonly string[] = ['six_floods_simulator.c', 'financial_model.py', 'simulation_results.json'];

/** Saves the wanted files that are attached inside a PDF. Any others are named, but left where they are. */
export async function takeAttachments(pdfPath: string, folder: string): Promise<{ saved: string[]; missing: string[]; others: string[] }> {
  const pdf = await openPdf(pdfPath);
  const saved: string[] = [];
  const others: string[] = [];
  try {
    for (const [id, { filename }] of (await pdf.getAttachments()) ?? []) {
      // A PDF can claim any path it likes for a file. Only the last part counts.
      const name = basename(filename.replaceAll('\\', '/'));
      if (!WANTED.includes(name)) {
        others.push(name);
        continue;
      }
      const content = await pdf.getAttachmentContent(id);
      if (!content) continue;
      mkdirSync(folder, { recursive: true });
      writeFileSync(join(folder, name), content);
      saved.push(name);
    }
  } finally {
    await pdf.loadingTask.destroy();
  }
  return { saved, others, missing: WANTED.filter((name) => !saved.includes(name)) };
}
