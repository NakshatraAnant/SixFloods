/** So many at once, then so many a second. Keeps one visitor from drowning out the rest. */
export class Allowance {
  private left: number;
  private last = Date.now();

  constructor(
    private readonly most: number,
    private readonly perSecond: number,
  ) {
    this.left = most;
  }

  take(): boolean {
    const now = Date.now();
    this.left = Math.min(this.most, this.left + ((now - this.last) / 1000) * this.perSecond);
    this.last = now;
    if (this.left < 1) return false;
    this.left -= 1;
    return true;
  }

  get spent(): boolean {
    return this.left + ((Date.now() - this.last) / 1000) * this.perSecond < 1;
  }

  /** Full again, so it can be forgotten. */
  get rested(): boolean {
    return this.left + ((Date.now() - this.last) / 1000) * this.perSecond >= this.most;
  }
}

/** One allowance for each visitor, by network address. */
export class Allowances {
  private readonly each = new Map<string, Allowance>();

  constructor(
    private readonly most: number,
    private readonly perSecond: number,
  ) {}

  /** True if nothing is left just now. */
  spent(who: string): boolean {
    return this.each.get(who)?.spent ?? false;
  }

  take(who: string): boolean {
    let allowance = this.each.get(who);
    if (!allowance) {
      for (const [other, old] of this.each) if (old.rested) this.each.delete(other);
      allowance = new Allowance(this.most, this.perSecond);
      this.each.set(who, allowance);
    }
    return allowance.take();
  }
}
