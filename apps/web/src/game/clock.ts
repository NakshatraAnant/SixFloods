/** One timer that can be paused, finished early or thrown away. */
export class Clock {
  private timer: ReturnType<typeof setTimeout> | null = null;
  private job: (() => void) | null = null;
  private left = 0;
  private due = 0;
  private stopped = false;

  get busy(): boolean {
    return this.job !== null;
  }

  get paused(): boolean {
    return this.stopped;
  }

  /** Replaces whatever was waiting. */
  run(milliseconds: number, job: () => void): void {
    this.cancel();
    this.job = job;
    this.left = milliseconds;
    if (!this.stopped) this.start();
  }

  pause(): void {
    if (this.timer !== null) {
      clearTimeout(this.timer);
      this.timer = null;
      this.left = Math.max(0, this.due - Date.now());
    }
    this.stopped = true;
  }

  resume(): void {
    this.stopped = false;
    if (this.job && this.timer === null) this.start();
  }

  /** Does the waiting job now. */
  finish(): void {
    const job = this.job;
    this.cancel();
    job?.();
  }

  cancel(): void {
    if (this.timer !== null) clearTimeout(this.timer);
    this.timer = null;
    this.job = null;
  }

  private start(): void {
    this.due = Date.now() + this.left;
    this.timer = setTimeout(() => this.finish(), this.left);
  }
}
