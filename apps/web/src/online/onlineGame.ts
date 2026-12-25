import { type Action, type GameEvent, type PlayerView, type Seat, type SeatAction, whyNotInView } from '@game/engine';
import type { ServerMessage, Step } from '@game/online';
import type { ScreenReport } from '@game/records';
import { type LogLine, tellEvents } from '../game/log.ts';
import { thinkingTime } from '../game/pacing.ts';
import { GameSession, harvestAfter, type Shown } from '../game/session.ts';
import { Stopwatch } from '../game/stopwatch.ts';
import { pace } from '../settings.ts';

/** After a flood the game goes on by itself, so that one person still reading does not hold up the table. */
const LONGEST_REST = 25_000;

const MOVING_CARDS: Action['type'][] = ['putCard', 'takeBack', 'sluice'];

/** A step with nothing to watch, such as a card moved in secret or a rival who is done talking. */
const isQuiet = (step: Step) => step.events.every((event) => event.type === 'drafted');

const floodIsOver = (view: PlayerView) => (view.phase === 'omen' && view.flood > 0) || view.phase === 'scoring';

/**
 * A game whose real state is on the server. Steps arrive as fast as they happen and are shown one after another
 * at this screen's own speed. This player's turn begins when the show has caught up.
 */
let games = 0;

export class OnlineGame extends GameSession {
  /** Tells one game from the next, so that the screen starts afresh. */
  readonly id = ++games;
  private queue: Step[] = [];
  /** The table as the server last described it. The screen may still be showing something earlier. */
  private latest: PlayerView;
  private lastStep: number;
  /** A move that has been sent and not yet answered. */
  private sent: Action['type'] | null = null;
  private busy = false;
  private restedAfter = 0;

  constructor(
    start: Extract<ServerMessage, { type: 'game' }>,
    readonly seat: Seat,
    bots: Seat[],
    private readonly send: (action: SeatAction) => boolean,
    private readonly onSeen: (step: number) => void,
    private readonly onOver: (report: ScreenReport) => void,
  ) {
    super();
    const { view, history } = start;
    this.watch = new Stopwatch(undefined, start.step > 0 ? Math.max(1, view.flood) : 0);
    if (view.phase !== 'finished') this.watch.start();
    this.latest = view;
    this.lastStep = start.step;
    const telling = { names: view.players.map((p) => p.name), rules: view.rules, you: seat };
    const log: LogLine[] = [];
    let harvest: GameEvent[] = [];
    for (const { flood, events } of history) {
      log.push(...tellEvents(events, telling, flood, log.length));
      harvest = harvestAfter(harvest, events);
    }
    this.shown = {
      view,
      ...this.standing(view),
      people: [seat],
      bots,
      thinking: null,
      moment: null,
      log,
      harvest,
      paused: false,
      resting: false,
      sending: false,
    };
    this.resumeFrom(log, harvest);
  }

  protected you(): Seat {
    return this.seat;
  }

  setBots(bots: Seat[]): void {
    if (bots.join() !== this.shown.bots.join()) this.change({ bots });
  }

  protected standing(view: PlayerView): Pick<Shown, 'seat' | 'cover' | 'open'> {
    return { cover: null, open: null, seat: this.mayAct(view) ? this.seat : null };
  }

  private mayAct(view: PlayerView): boolean {
    if (view.phase === 'parley') return true;
    if (view.phase === 'commit' || view.phase === 'discard') return !view.ready[this.seat];
    return view.turn === this.seat;
  }

  // ------------------------------------------------------------ What the player does

  why(action: Action): string | null {
    // In Parley several deals may go out together. Otherwise one move is answered before the next.
    if (this.sent && (this.latest.turn !== null || this.sent === action.type)) return 'One moment: your last move is on its way.';
    return whyNotInView(this.latest, action);
  }

  act(action: Action): string | null {
    const reason = this.why(action);
    if (reason) return reason;
    if (!('seat' in action)) return 'The server does that.';
    if (!this.send(action)) return 'You are not connected. Trying to reach the server again.';
    if (!MOVING_CARDS.includes(action.type)) {
      this.sent = action.type;
      this.change({ sending: true });
    }
    if (this.shown.paused) this.resume();
    return null;
  }

  /** The server refused the last move, and has said why. */
  refused(): void {
    this.answered();
  }

  private answered(): void {
    this.sent = null;
    if (this.shown.sending) this.change({ sending: false });
  }

  goOn = (): void => {
    if (!this.shown.resting) return;
    this.restedAfter = this.shown.view.flood;
    this.change({ resting: false });
    this.playNext();
  };

  // ------------------------------------------------------------ What the server sends

  receive(steps: Step[]): void {
    const last = steps[steps.length - 1];
    if (!last) return;
    this.latest = last.view;
    this.answered();
    this.queue.push(...steps);
    if (!this.busy && !this.shown.resting) this.playNext();
  }

  private playNext = (): void => {
    for (;;) {
      const { view } = this.shown;
      if (floodIsOver(view) && this.restedAfter !== view.flood) {
        this.busy = false;
        this.stopHere({ resting: true, moment: null });
        this.clock.run(LONGEST_REST, this.goOn);
        return;
      }
      const step = this.queue.shift();
      if (!step) {
        this.busy = false;
        this.stopHere({ moment: null });
        this.onSeen(this.lastStep);
        if (view.phase === 'finished') {
          this.watch.stop();
          this.onOver(this.watch.report());
        }
        return;
      }
      this.lastStep = step.number;
      if (isQuiet(step)) {
        this.change({ view: step.view, ...this.standing(step.view) });
        continue;
      }
      this.busy = true;
      if (step.bot === null) {
        this.show(step);
        return;
      }
      const together = view.turn === null;
      this.change({ thinking: step.bot, moment: view.phase === 'river' ? this.shown.moment : null });
      this.clock.run(this.hurrying ? 0 : thinkingTime(!together) * pace(), () => this.show(step));
      return;
    }
  };

  private show(step: Step): void {
    const mine = step.bot === null && step.events.some((event) => 'seat' in event && event.seat === this.seat);
    this.present(step.view, step.events, mine, this.playNext);
  }
}
