import type { GateNotes } from './gate.ts';
import type { StoredHost } from './host.ts';
import type { Playtest } from './playtest.ts';

/** Everything the studio's screens draw, apart from the simulator's reports. */
export interface StudioData {
  /** Invented records, made by the demo command. */
  demo: boolean;
  hosts: StoredHost[];
  playtests: Playtest[];
  notes: GateNotes;
}

/** Files the studio can hand over. */
export const EXPORTS = {
  'everything.zip': 'Everything, as spreadsheets and as JSON, in one file',
  'everything.json': 'Everything, as JSON',
  'playtests.csv': 'Games, one row each',
  'players.csv': 'Players, one row each',
  'times.csv': 'Timed floods, one row each',
  'hosts.csv': 'Host sign-ups, one row each',
} as const;
export type ExportName = keyof typeof EXPORTS;
