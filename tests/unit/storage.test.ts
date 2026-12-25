import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { crc32 } from 'node:zlib';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { JsonStore, type Kept, openStore, type Store } from '../../apps/server/src/store.ts';
import { zip } from '../../apps/server/src/zip.ts';

interface Note extends Kept {
  text: string;
}

let folder: string;
beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), 'storage-'));
});
afterEach(() => rmSync(folder, { recursive: true, force: true }));

const note = (id: string, minute: number, text = id): Note => ({ id, at: `2026-01-01T10:0${minute}:00.000Z`, text });

const kinds: [string, () => Promise<Store>][] = [
  ['the built-in database', () => openStore(folder)],
  ['a JSON file', async () => new JsonStore(join(folder, 'studio.json'))],
];

describe.each(kinds)('Storage in %s', (_, open) => {
  it('gives back what was put in, the newest first, and keeps the shelves apart', async () => {
    const store = await open();
    store.put('hosts', note('b', 2));
    store.put('hosts', note('c', 3));
    store.put('hosts', note('a', 1));
    store.put('playtests', note('p', 1));
    expect(store.all('hosts').map((each) => each.id)).toEqual(['c', 'b', 'a']);
    expect(store.all('playtests').map((each) => each.id)).toEqual(['p']);
    expect(store.get<Note>('hosts', 'b')).toEqual(note('b', 2));
    expect(store.get('hosts', 'p')).toBeNull();
    store.close();
  });

  it('replaces what has the same id, and removes only what is asked', async () => {
    const store = await open();
    store.put('hosts', note('a', 1, 'first'));
    store.put('hosts', note('b', 1));
    store.put('hosts', note('a', 1, 'it\'s "changed"; DROP TABLE hosts; -- 川'));
    expect(store.all('hosts')).toHaveLength(2);
    expect(store.get<Note>('hosts', 'a')?.text).toBe('it\'s "changed"; DROP TABLE hosts; -- 川');
    expect(store.remove('hosts', 'a')).toBe(true);
    expect(store.remove('hosts', 'a')).toBe(false);
    expect(store.all('hosts').map((each) => each.id)).toEqual(['b']);
    store.close();
  });

  it('still has everything after the server restarts', async () => {
    const first = await open();
    first.put('playtests', note('a', 1));
    first.close();
    const second = await open();
    expect(second.all('playtests')).toEqual([note('a', 1)]);
    second.close();
  });

  it('hands out copies, so nothing changes by accident', async () => {
    const store = await open();
    const mine = note('a', 1);
    store.put('hosts', mine);
    mine.text = 'changed outside';
    store.all<Note>('hosts')[0]!.text = 'changed outside';
    expect(store.get<Note>('hosts', 'a')?.text).toBe('a');
    store.close();
  });
});

describe('Moving from the JSON file to the database', () => {
  it('takes everything along, once', async () => {
    const old = new JsonStore(join(folder, 'studio.json'));
    old.put('hosts', note('a', 1));
    old.put('playtests', note('p', 2));
    const store = await openStore(folder);
    expect(store.all('hosts')).toEqual([note('a', 1)]);
    expect(store.all('playtests')).toEqual([note('p', 2)]);
    store.remove('hosts', 'a');
    store.close();
    expect(existsSync(join(folder, 'studio.json'))).toBe(false);
    // The old file is kept under another name, and does not bring deleted things back.
    expect(existsSync(join(folder, 'studio.json.moved'))).toBe(true);
    const again = await openStore(folder);
    expect(again.all('hosts')).toEqual([]);
    again.close();
  });
});

describe('Packing files into one zip', () => {
  it('writes an archive whose list, sizes and check sums all agree', () => {
    const files = [
      { name: 'one.txt', data: Buffer.from('hello') },
      { name: 'zwölf.pdf', data: readFileSync(import.meta.filename) },
      { name: 'empty', data: Buffer.alloc(0) },
    ];
    const packed = zip(files, new Date(2026, 11, 24, 13, 30, 8));
    const end = packed.subarray(-22);
    expect(end.readUInt32LE(0)).toBe(0x06054b50);
    expect(end.readUInt16LE(10)).toBe(files.length);
    const [listSize, listStart] = [end.readUInt32LE(12), end.readUInt32LE(16)];
    expect(listStart + listSize + 22).toBe(packed.length);
    let at = listStart;
    for (const file of files) {
      expect(packed.readUInt32LE(at)).toBe(0x02014b50);
      const [date, sum, size, length, start] = [14, 16, 24, 28, 42].map((offset, i) =>
        i === 0 || i === 3 ? packed.readUInt16LE(at + offset) : packed.readUInt32LE(at + offset),
      ) as [number, number, number, number, number];
      expect([date >> 9, (date >> 5) & 15, date & 31]).toEqual([46, 12, 24]);
      expect(packed.toString('utf8', at + 46, at + 46 + length)).toBe(file.name);
      expect(size).toBe(file.data.length);
      expect(packed.readUInt32LE(start)).toBe(0x04034b50);
      const body = start + 30 + packed.readUInt16LE(start + 26);
      const inside = packed.subarray(body, body + size);
      expect(inside.equals(file.data)).toBe(true);
      expect(crc32(inside)).toBe(sum);
      at += 46 + length;
    }
  });
});
