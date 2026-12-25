import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

/** What is kept, by kind. */
export const SHELVES = ['hosts', 'playtests', 'studio'] as const;
export type Shelf = (typeof SHELVES)[number];

/** Everything kept has a name of its own and the moment it was first saved. */
export interface Kept {
  id: string;
  at: string;
}

export interface Store {
  /** Everything on a shelf, the newest first. */
  all<T extends Kept>(shelf: Shelf): T[];
  get<T extends Kept>(shelf: Shelf, id: string): T | null;
  /** Saves something new, or replaces what has the same id. */
  put<T extends Kept>(shelf: Shelf, item: T): void;
  /** False if there was nothing to remove. */
  remove(shelf: Shelf, id: string): boolean;
  close(): void;
}

const FILE = 'studio';

/** Opens the database in `folder`. Node versions without SQLite use one JSON file instead. */
export async function openStore(folder: string): Promise<Store> {
  mkdirSync(folder, { recursive: true });
  const json = join(folder, `${FILE}.json`);
  let sqlite: typeof import('node:sqlite');
  try {
    sqlite = await import('node:sqlite');
  } catch {
    return new JsonStore(json);
  }
  const store = new SqliteStore(new sqlite.DatabaseSync(join(folder, `${FILE}.db`)));
  if (existsSync(json)) {
    // Node has been updated since the last run, so what the JSON file holds moves into the database.
    const old = new JsonStore(json);
    for (const shelf of SHELVES) for (const item of old.all(shelf)) store.put(shelf, item);
    renameSync(json, `${json}.moved`);
  }
  return store;
}

class SqliteStore implements Store {
  constructor(private readonly db: InstanceType<typeof import('node:sqlite').DatabaseSync>) {
    db.exec('PRAGMA busy_timeout = 2000');
    for (const shelf of SHELVES) {
      db.exec(`CREATE TABLE IF NOT EXISTS ${shelf} (id TEXT PRIMARY KEY, at TEXT NOT NULL, body TEXT NOT NULL) STRICT`);
    }
  }

  all<T extends Kept>(shelf: Shelf): T[] {
    return this.db
      .prepare(`SELECT body FROM ${shelf} ORDER BY at DESC, rowid DESC`)
      .all()
      .map((row) => JSON.parse(String(row.body)) as T);
  }

  get<T extends Kept>(shelf: Shelf, id: string): T | null {
    const row = this.db.prepare(`SELECT body FROM ${shelf} WHERE id = ?`).get(id);
    return row ? (JSON.parse(String(row.body)) as T) : null;
  }

  put<T extends Kept>(shelf: Shelf, item: T): void {
    this.db
      .prepare(`INSERT INTO ${shelf} (id, at, body) VALUES (?, ?, ?) ON CONFLICT (id) DO UPDATE SET at = excluded.at, body = excluded.body`)
      .run(item.id, item.at, JSON.stringify(item));
  }

  remove(shelf: Shelf, id: string): boolean {
    return Number(this.db.prepare(`DELETE FROM ${shelf} WHERE id = ?`).run(id).changes) > 0;
  }

  close(): void {
    this.db.close();
  }
}

/** The same thing in one readable file, for versions of Node that have no database built in. */
export class JsonStore implements Store {
  private readonly shelves: Record<Shelf, Kept[]>;

  constructor(private readonly file: string) {
    const empty = Object.fromEntries(SHELVES.map((shelf) => [shelf, []])) as unknown as Record<Shelf, Kept[]>;
    this.shelves = existsSync(file) ? { ...empty, ...JSON.parse(readFileSync(file, 'utf8')) } : empty;
  }

  all<T extends Kept>(shelf: Shelf): T[] {
    return this.shelves[shelf]
      .map((item, i) => ({ item, i }))
      .sort((a, b) => b.item.at.localeCompare(a.item.at) || b.i - a.i)
      .map(({ item }) => structuredClone(item) as T);
  }

  get<T extends Kept>(shelf: Shelf, id: string): T | null {
    const item = this.shelves[shelf].find((each) => each.id === id);
    return item ? (structuredClone(item) as T) : null;
  }

  put<T extends Kept>(shelf: Shelf, item: T): void {
    const items = this.shelves[shelf];
    const at = items.findIndex((each) => each.id === item.id);
    if (at < 0) items.push(structuredClone(item));
    else items[at] = structuredClone(item);
    this.write();
  }

  remove(shelf: Shelf, id: string): boolean {
    const items = this.shelves[shelf];
    const at = items.findIndex((each) => each.id === id);
    if (at < 0) return false;
    items.splice(at, 1);
    this.write();
    return true;
  }

  close(): void {
    // Every change is already in the file.
  }

  /** The new file is finished before it takes the old one's place, so a crash cannot leave half of one. */
  private write(): void {
    writeFileSync(`${this.file}.new`, JSON.stringify(this.shelves, null, 1));
    renameSync(`${this.file}.new`, this.file);
  }
}
