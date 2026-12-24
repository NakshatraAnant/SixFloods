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

/** Counts by value, such as "score 48: 12 players". */
export type Histogram = Record<number, number>;

export function entries(histogram: Histogram): [value: number, count: number][] {
  return Object.entries(histogram)
    .map(([value, count]): [number, number] => [Number(value), count])
    .sort((a, b) => a[0] - b[0]);
}

export function total(histogram: Histogram): number {
  return Object.values(histogram).reduce((sum, count) => sum + count, 0);
}

export function mean(histogram: Histogram): number {
  const n = total(histogram);
  return n === 0 ? 0 : entries(histogram).reduce((sum, [value, count]) => sum + value * count, 0) / n;
}

export function deviation(histogram: Histogram): number {
  const n = total(histogram);
  if (n === 0) return 0;
  const m = mean(histogram);
  return Math.sqrt(entries(histogram).reduce((sum, [value, count]) => sum + (value - m) ** 2 * count, 0) / n);
}

/** The value below which a given share of the counts lie. 0.5 is the median. */
export function quantile(histogram: Histogram, share: number): number {
  const target = total(histogram) * share;
  let seen = 0;
  let last = 0;
  for (const [value, count] of entries(histogram)) {
    seen += count;
    last = value;
    if (seen >= target) return value;
  }
  return last;
}
