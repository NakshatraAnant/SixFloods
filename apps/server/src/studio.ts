import {
  dayOf,
  type ExportName,
  EXPORTS,
  type GateNotes,
  hostsCsv,
  noNotes,
  type Playtest,
  playersCsv,
  playtestsCsv,
  type StoredHost,
  type StudioData,
  timesCsv,
} from '@game/records';
import { z } from 'zod';
import type { Reply } from './api.ts';
import { gateNotes, keepPlaytest, readTable } from './playtests.ts';
import { simulatedReports } from './simulated.ts';
import type { Store } from './store.ts';
import { zip } from './zip.ts';

const TYPES = { csv: 'text/csv; charset=utf-8', json: 'application/json; charset=utf-8', zip: 'application/zip' };

const refuse = (status: number, error: string): Reply => ({ status, body: { error } });
const removal = z.strictObject({ shelf: z.enum(['hosts', 'playtests']), id: z.string().max(60) });

export interface StudioOptions {
  store: Store;
  /** This server shows invented records only. */
  demo: boolean;
  /** Where the simulator leaves its reports. */
  reports: string;
}

/** What someone with the key can see and do. The door is watched by whoever calls these. */
export function studioRoutes({ store, demo, reports }: StudioOptions): Record<string, (body: unknown) => Reply> {
  const everything = (): StudioData => ({
    demo,
    hosts: store.all<StoredHost>('hosts'),
    playtests: store.all<Playtest>('playtests'),
    notes: store.get<GateNotes>('studio', 'gate') ?? noNotes(),
  });

  const file = (name: ExportName): string => {
    const { hosts, playtests } = everything();
    switch (name) {
      case 'hosts.csv':
        return hostsCsv(hosts);
      case 'playtests.csv':
        return playtestsCsv(playtests);
      case 'players.csv':
        return playersCsv(playtests);
      case 'times.csv':
        return timesCsv(playtests);
      default:
        return JSON.stringify({ made: new Date().toISOString(), ...everything() }, null, 2);
    }
  };

  const download = (name: ExportName): Reply => {
    const [title, kind] = name.split('.') as [string, keyof typeof TYPES];
    const parts = (Object.keys(EXPORTS) as ExportName[]).filter((each) => !each.endsWith('.zip'));
    const data = kind === 'zip' ? zip(parts.map((each) => ({ name: each, data: Buffer.from(file(each)) }))) : Buffer.from(file(name));
    return { file: { name: `${demo ? 'demo-' : ''}${title}-${dayOf(new Date())}.${kind}`, type: TYPES[kind], data } };
  };

  return {
    'GET /api/studio/all': () => ({ body: everything() }),
    'GET /api/studio/simulated': () => ({ body: simulatedReports(reports) }),
    'POST /api/studio/playtests': (body) => {
      const read = readTable(body);
      if ('error' in read) return refuse(422, read.error);
      const kept = keepPlaytest(store, read.playtest, demo);
      return kept ? { body: kept } : refuse(409, 'This record belongs to a game on a screen, so it cannot be replaced.');
    },
    'POST /api/studio/delete': (body) => {
      const read = removal.safeParse(body);
      if (!read.success) return refuse(422, 'There is nothing like that to delete.');
      return { body: { removed: store.remove(read.data.shelf, read.data.id) } };
    },
    'POST /api/studio/notes': (body) => {
      const read = gateNotes.safeParse(body);
      if (!read.success) return refuse(422, 'These notes cannot be kept. Hours must be between 0 and 168.');
      const kept = { ...read.data, at: new Date().toISOString() };
      store.put<GateNotes>('studio', kept);
      return { body: kept };
    },
    ...Object.fromEntries((Object.keys(EXPORTS) as ExportName[]).map((name) => [`GET /api/studio/export/${name}`, () => download(name)])),
  };
}
