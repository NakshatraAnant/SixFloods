import type { Action, GameEvent, PlayerView, Seat } from '@game/engine';
import { useSyncExternalStore } from 'react';
import { pace } from '../settings.ts';
import { Clock } from './clock.ts';
import { type LogLine, tellEvents } from './log.ts';
import { beatsFor } from './pacing.ts';
import { playFor } from './sound.ts';
import { PART_OF, Stopwatch } from './stopwatch.ts';

/** What has just happened and how far its show has got. */
export interface Moment {
  id: number;
  events: GameEvent[];
  beat: number;
  /** True on the last beat, when the outcome is on the board. */
  settled: boolean;
}

/** Why the screen must change hands. */
export interface Cover {
  seat: Seat;
  why: 'commit' | 'turnCard' | 'discard' | 'look';
}

/** Everything the game screen draws. It never holds more than a `PlayerView` allows. */
export interface Shown {
  view: PlayerView;
  /** The seat whose controls are on screen, or null when nobody here has to act. */
  seat: Seat | null;
  /** Seats played at this screen. */
  people: Seat[];
  /** Seats played by the computer. */
  bots: Seat[];
  cover: Cover | null;
  /** In pass-and-play: whose secrets are on screen. */
  open: Seat | null;
  thinking: Seat | null;
  moment: Moment | null;
  log: LogLine[];
  /** What this flood's Harvest has brought so far. */
  harvest: GameEvent[];
  paused: boolean;
  /** A flood is over and the game waits for someone to press on. */
  resting: boolean;
  /** Online: a move is on its way to the server, which has not answered yet. */
  sending: boolean;
}

/**
 * The Harvest is in, and neither the next flood nor the final count has begun. The view says so a moment before the
 * screen has finished showing the silt.
 */
export const betweenFloods = ({ phase, flood }: Pick<PlayerView, 'phase' | 'flood'>): boolean =>
  (phase === 'omen' && flood > 0) || phase === 'scoring';

export abstract class GameSession {
  protected clock = new Clock();
  /** Runs only in games that are written down. */
  protected watch = new Stopwatch();
  protected shown!: Shown;
  private listeners = new Set<() => void>();
  private playing: {
    id: number;
    before: PlayerView;
    after: PlayerView;
    events: GameEvent[];
    beats: number[];
    beat: number;
    next: () => void;
  } | null = null;
  /** The log and harvest once the present moment has played out. This is what gets saved. */
  protected ahead: Pick<Shown, 'log' | 'harvest'> = { log: [], harvest: [] };
  private moments = 0;
  private lines = 0;
  /** Skipping: every moment jumps to its outcome until the game next stops. */
  protected hurrying = false;
  /** Stepping: the next moment jumps to its outcome, then holds. */
  private stepping = false;

  /** Does something, or says in plain English why it cannot be done. */
  abstract act(action: Action): string | null;
  /** Why something is not allowed, or null if it is. */
  abstract why(action: Action): string | null;
  /** The seat that log lines call "you", if this screen belongs to one player. */
  protected abstract you(): Seat | null;

  getShown = (): Shown => this.shown;

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  protected change(patch: Partial<Shown>): void {
    this.shown = { ...this.shown, ...patch };
    const { view, resting } = this.shown;
    this.watch.at(view.flood, resting ? 'harvest' : (PART_OF[view.phase] ?? null));
    for (const listener of this.listeners) listener();
  }

  /** The session is no longer on screen. */
  close(): void {
    this.clock.cancel();
    this.watch.stop();
    this.playing = null;
  }

  /** Someone has opened a rule while playing. */
  lookedUp(rule: string): void {
    this.watch.lookedUp(rule);
  }

  // ------------------------------------------------------------ The show

  /** How long each beat of a moment lasts at normal speed. */
  protected beats(events: GameEvent[], byPerson: boolean): number[] {
    return beatsFor(events, byPerson);
  }

  /** Puts what happened on screen, one beat at a time, then calls `next`. */
  protected present(after: PlayerView, events: GameEvent[], byPerson: boolean, next: () => void): void {
    const beats = this.beats(events, byPerson);
    const jump = this.hurrying || this.stepping || pace() === 0;
    this.stepping = false;
    this.ahead = { log: this.addToLog(events, after), harvest: harvestAfter(this.ahead.harvest, events) };
    this.playing = {
      id: ++this.moments,
      before: this.shown.view,
      after,
      events,
      beats,
      beat: jump ? beats.length - 1 : 0,
      next,
    };
    this.showBeat();
  }

  private showBeat(): void {
    const playing = this.playing;
    if (!playing) return;
    const { id, before, after, events, beats, beat } = playing;
    const settled = beat === beats.length - 1;
    const view = settled ? after : before;
    this.change({
      ...this.standing(view),
      view,
      thinking: null,
      moment: { id, events, beat, settled },
      ...(settled ? this.ahead : {}),
    });
    if (!this.hurrying) playFor(events, beat);
    this.clock.run(this.hurrying ? 0 : (beats[beat] ?? 0) * pace(), this.nextBeat);
  }

  private nextBeat = (): void => {
    const playing = this.playing;
    if (!playing) return;
    if (playing.beat < playing.beats.length - 1) {
      playing.beat++;
      this.showBeat();
      return;
    }
    this.playing = null;
    playing.next();
  };

  /** Who may act and what must be covered, worked out from the view about to be shown. */
  protected abstract standing(view: PlayerView): Pick<Shown, 'seat' | 'cover' | 'open'>;

  private addToLog(events: GameEvent[], view: PlayerView): LogLine[] {
    const telling = { names: view.players.map((p) => p.name), rules: view.rules, you: this.you() };
    const lines = tellEvents(events, telling, view.flood, this.lines);
    this.lines += lines.length;
    return lines.length > 0 ? [...this.ahead.log, ...lines] : this.ahead.log;
  }

  protected resumeFrom(log: LogLine[], harvest: GameEvent[]): void {
    this.ahead = { log, harvest };
    this.lines = (log[log.length - 1]?.id ?? -1) + 1;
  }

  /** The game has reached a point where it waits for a person. */
  protected stopHere(patch: Partial<Shown> = {}): void {
    this.hurrying = false;
    this.stepping = false;
    this.change({ thinking: null, ...patch });
  }

  // ------------------------------------------------------------ Controls for the show

  pause = (): void => {
    this.clock.pause();
    this.change({ paused: true });
  };

  resume = (): void => {
    this.clock.resume();
    this.change({ paused: false });
  };

  /** Shows the outcome of this step, or of the next one, and holds there. */
  step = (): void => {
    if (!this.clock.paused) this.pause();
    const playing = this.playing;
    if (playing && playing.beat < playing.beats.length - 1) {
      playing.beat = playing.beats.length - 1;
      this.showBeat();
      return;
    }
    if (!this.clock.busy) return;
    this.stepping = true;
    this.clock.finish();
  };

  /** Runs on to the next point where a person has something to decide. */
  skip = (): void => {
    if (!this.clock.busy) return;
    this.hurrying = true;
    this.change({ paused: false });
    if (this.playing) this.playing.beat = this.playing.beats.length - 1;
    this.clock.resume();
    if (this.playing) this.showBeat();
    else this.clock.finish();
  };

  /** Moves on after a flood. */
  abstract goOn(): void;
}

/** What this flood's Harvest has brought, once these events are added. A new flood starts again from nothing. */
export function harvestAfter(harvest: GameEvent[], events: GameEvent[]): GameEvent[] {
  if (events.some((event) => event.type === 'floodBegan')) return [];
  const gains = events.filter(
    (event) =>
      (event.type === 'grain' && ['beside', 'granaryLease', 'siltRights', 'ombrel'].includes(event.source)) ||
      ['stilthouseScored', 'leveeTook', 'steadingLost', 'silted'].includes(event.type),
  );
  return gains.length > 0 ? [...harvest, ...gains] : harvest;
}

export function useShown(session: GameSession): Shown {
  return useSyncExternalStore(session.subscribe, session.getShown);
}
