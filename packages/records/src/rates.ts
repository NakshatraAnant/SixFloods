/** A share between 0 and 1 with its 95% interval. */
export interface Rate {
  rate: number;
  low: number;
  high: number;
  n: number;
}

/** 95% of a bell curve lies within this many standard errors. */
const Z = 1.96;

/** Wilson's interval: honest even when there are few games or nobody ever wins. */
export function rateOf(wins: number, n: number): Rate {
  if (n === 0) return { rate: 0, low: 0, high: 1, n };
  const p = wins / n;
  const z2 = Z * Z;
  const middle = (p + z2 / (2 * n)) / (1 + z2 / n);
  const half = (Z * Math.sqrt((p * (1 - p)) / n + z2 / (4 * n * n))) / (1 + z2 / n);
  return { rate: p, low: Math.max(0, middle - half), high: Math.min(1, middle + half), n };
}

/** True when two rates differ by more than chance would usually explain. */
export function differs(a: Rate, b: Rate): boolean {
  if (a.n === 0 || b.n === 0) return false;
  const spread = Math.sqrt((a.rate * (1 - a.rate)) / a.n + (b.rate * (1 - b.rate)) / b.n);
  return Math.abs(a.rate - b.rate) > Z * spread;
}

/** The middle value, or null when there is none. */
/** "7%", or "0.7%": shares under a tenth keep one decimal, because that is where they differ. */
export function percent(share: number): string {
  const value = share * 100;
  const tenths = Math.round(value * 10) / 10;
  return `${value < 10 ? tenths : Math.round(value)}%`;
}

export function median(values: readonly number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const half = sorted.length >> 1;
  return sorted.length % 2 === 1 ? sorted[half]! : (sorted[half - 1]! + sorted[half]!) / 2;
}
