import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { takeAttachments, WANTED } from '../../tools/setup/attachments.ts';

/** The smallest PDF that has files attached. */
function pdfWith(files: Record<string, string>): Buffer {
  const names = Object.keys(files);
  const objects = [
    `<< /Type /Catalog /Pages 2 0 R /Names << /EmbeddedFiles << /Names [${names.map((name, i) => `(${name}) ${4 + 2 * i} 0 R`).join(' ')}] >> >> >>`,
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 100 100] >>',
    ...names.flatMap((name, i) => [
      `<< /Type /Filespec /F (${name}) /UF (${name}) /EF << /F ${5 + 2 * i} 0 R >> >>`,
      `<< /Type /EmbeddedFile /Length ${Buffer.byteLength(files[name]!)} >>\nstream\n${files[name]}\nendstream`,
    ]),
  ];
  let text = '%PDF-1.7\n';
  const starts = objects.map((object, i) => {
    const start = Buffer.byteLength(text);
    text += `${i + 1} 0 obj\n${object}\nendobj\n`;
    return start;
  });
  const table = Buffer.byteLength(text);
  text += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${starts.map((start) => `${String(start).padStart(10, '0')} 00000 n \n`).join('')}`;
  return Buffer.from(`${text}trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${table}\n%%EOF\n`);
}

describe('Taking files out of the blueprint', () => {
  let folder: string;
  beforeEach(() => {
    folder = mkdtempSync(join(tmpdir(), 'reference-'));
  });
  afterEach(() => rmSync(folder, { recursive: true, force: true }));

  const take = async (files: Record<string, string>) => {
    writeFileSync(join(folder, 'blueprint.pdf'), pdfWith(files));
    return takeAttachments(join(folder, 'blueprint.pdf'), join(folder, 'out'));
  };

  it('saves the three files exactly as they are', async () => {
    const files = Object.fromEntries(WANTED.map((name) => [name, `the inside of ${name}\n`]));
    expect(await take(files)).toMatchObject({ missing: [], others: [] });
    for (const [name, inside] of Object.entries(files)) expect(readFileSync(join(folder, 'out', name), 'utf8')).toBe(inside);
  });

  it('says what is missing, and writes nothing it was not asked for', async () => {
    const taken = await take({ 'financial_model.py': 'print(1)', '../../escaped.txt': 'no', 'notes.txt': 'no' });
    expect(taken.saved).toEqual(['financial_model.py']);
    expect(taken.missing).toEqual(['six_floods_simulator.c', 'simulation_results.json']);
    expect(taken.others.sort()).toEqual(['escaped.txt', 'notes.txt']);
    expect(readdirSync(join(folder, 'out'))).toEqual(['financial_model.py']);
    expect(readdirSync(folder).sort()).toEqual(['blueprint.pdf', 'out']);
  });
});
